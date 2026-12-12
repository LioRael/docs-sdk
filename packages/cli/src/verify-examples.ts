import { createRequire } from "node:module"
import { readlink } from "node:fs/promises"
import { resolve } from "node:path"
import { canonicalJson, DocsError, type ExampleAsset, type ExampleModule } from "@docs-sdk-dev/core"
import { createDocumentationEvents } from "@docs-sdk-dev/core/events"
import { resolveContext } from "@docs-sdk-dev/reader"
import {
  capture,
  digest,
  prepareProjectAnalysis,
  snapshotSourceMap,
} from "@docs-sdk-dev/node/internal/project"
import {
  planProjectPublication,
  publicationRecord,
  verifyLocalPublication,
} from "@docs-sdk-dev/node/internal/publication"
import { verifyExample } from "./verify-example.js"
import type { Interaction } from "./guide-interactions.js"
import { workflowArgs } from "./commands.js"

const validator = {
  id: "docs-sdk/verify-examples",
  version: createRequire(import.meta.url)("../package.json").version as string,
}
const kinds = ["types", "build", "render"] as const

async function currentPublication(root: string, snapshot: string) {
  const target = await readlink(resolve(root, "dist/site")).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
      return ""
    },
  )
  const revision = /^revisions\/([0-9a-f]{64})$/.exec(target)?.[1]
  const record = revision && (await publicationRecord(root, revision))
  if (!record || record.revision !== snapshot)
    throw new DocsError(
      "DOCS_EXAMPLE_PUBLICATION_STALE",
      "Run docs build to create a current publication before verifying rendered examples.",
    )
  await verifyLocalPublication(resolve(root, "dist", target), record.inventoryRevision)
  return record.buildRevision
}

/** Project configuration and all example tooling are invoked only after explicit CLI consent. */
export async function verifyExamples(root: string, args: string[], signal?: AbortSignal) {
  const { positional, input } = workflowArgs(
    args,
    { example: "example" },
    {
      "allow-execute": "allowExecute",
    },
  )
  if (positional.length)
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Expected docs verify-examples [--example <id>] --allow-execute.",
    )
  return verifyDeclaredExamples(
    root,
    {
      allowExecute: input.allowExecute === true,
      example: typeof input.example === "string" ? input.example : undefined,
    },
    signal,
  )
}

export async function verifyDeclaredExamples(
  root: string,
  input: { allowExecute: boolean; example?: string; interactions?: readonly Interaction[] },
  signal?: AbortSignal,
) {
  if (!input.allowExecute)
    throw new DocsError(
      "DOCS_EXAMPLE_PERMISSION",
      "Verifying trusted project examples requires --allow-execute.",
    )
  signal?.throwIfAborted()
  const id = input.example
  const snapshot = await capture(root)
  const { definition, model } = await prepareProjectAnalysis(root, snapshot, {
    sourceHost: { signal },
  })
  const candidates = new Map<string, { module: ExampleModule; route?: string }>()
  function register(asset: ExampleAsset, route?: string) {
    if (id && asset.id !== id) return
    for (const variant of asset.variants ?? [asset]) {
      if (!input.interactions && !kinds.some((kind) => variant.verify?.[kind])) continue
      const context = variant.context ?? {}
      const key = canonicalJson([asset.id, context])
      const module = { ...variant, id: asset.id, context }
      const previous = candidates.get(key)
      if (
        previous &&
        (previous.module.source !== module.source ||
          previous.module.export !== module.export ||
          previous.module.framework !== module.framework ||
          canonicalJson(previous.module.verify) !== canonicalJson(module.verify))
      )
        throw new DocsError(
          "DOCS_EXAMPLE_AMBIGUOUS",
          "Conflicting verification declarations for " + key,
        )
      const selected =
        asset.variants &&
        resolveContext(asset.variants, {
          ...asset.projectionContext,
          ...context,
          ...asset.contextScope?.values,
        })
      const compatible = !selected || (selected.status === "exact" && selected.value === variant)
      if (!previous) candidates.set(key, { module, route: compatible ? route : undefined })
      else if (compatible && route && !previous.route) previous.route = route
    }
  }
  for (const asset of definition.examples ?? []) register(asset.example)
  const documents = await model.compile()
  for (const doc of documents)
    for (const section of doc.sections)
      for (const artifact of section.artifacts) {
        if (artifact.example) register(artifact.example, doc.route)
        for (const embedded of artifact.embeddedExamples ?? []) register(embedded, doc.route)
      }
  if (id && candidates.size === 0)
    throw new DocsError(
      "DOCS_EXAMPLE_UNVERIFIED",
      "No declared verification checks for example " + id,
      { source: id },
    )
  const subscriptions = definition.registry?.ordered.flatMap((extension) =>
    extension.events?.["example.run"] || extension.events?.["example.failed"]
      ? [extension.events]
      : [],
  )
  // An access-dependent verification can exercise multiple editions. Emit only for a public build.
  const events =
    subscriptions?.length && !planProjectPublication(snapshot, documents, definition).access
      ? createDocumentationEvents("build")
      : undefined
  for (const handlers of subscriptions ?? []) events?.use(handlers)
  const delivery = { visibility: "public", signal } as const
  const requiresPublication =
    !!input.interactions || [...candidates.values()].some(({ module }) => module.verify?.render)
  const publication = requiresPublication
    ? await currentPublication(root, snapshot.revision)
    : undefined
  const examples = []
  for (const { module, route } of candidates.values()) {
    signal?.throwIfAborted()
    const checks = input.interactions
      ? (["render"] as const)
      : kinds.filter((kind) => module.verify?.[kind])
    const data = { example: module.id, snapshotRevision: snapshot.revision }
    if (events) await events.emit("example.run", data, delivery)
    const result = await verifyExample(root, module, {
      allowProjectCode: true,
      interactions: input.interactions,
      checks,
      route,
      context: module.context,
      signal,
    }).catch(async (error) => {
      if (events) await events.emit("example.failed", data, delivery)
      throw error
    })
    if (events && result.checks.some((check) => check.status !== "passed"))
      await events.emit("example.failed", data, delivery)
    examples.push({
      id: module.id,
      context: module.context ?? {},
      source: module.source,
      export: module.export ?? "default",
      framework: module.framework ?? "solid",
      verify: module.verify,
      ...result,
      environmentDigest: digest(canonicalJson(result.environment)),
    })
  }
  if (
    (await capture(root)).revision !== snapshot.revision ||
    (publication && publication !== (await currentPublication(root, snapshot.revision)))
  )
    throw new DocsError(
      "DOCS_EXAMPLE_INPUT_CHANGED",
      "Example inputs changed during verification. Rebuild and retry.",
    )
  const software = { node: process.versions.node }
  const environmentDigest = digest(
    canonicalJson({
      platform: process.platform,
      arch: process.arch,
      software,
      environments: examples.map((item) => item.environmentDigest),
    }),
  )
  const status =
    examples.length === 0
      ? "not-requested"
      : examples.some((item) => item.checks.some((check) => check.status !== "passed"))
        ? "fail"
        : "pass"
  return {
    schemaVersion: 1,
    status,
    snapshotRevision: snapshot.revision,
    ...(input.interactions && { buildRevision: publication }),
    inputs: snapshotSourceMap(snapshot),
    validator,
    software,
    environmentDigest,
    examples,
  }
}
