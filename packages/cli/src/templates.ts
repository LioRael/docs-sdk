import { diffArtifacts, type ArtifactInventory } from "@docs-sdk-dev/reader"
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { randomUUID } from "node:crypto"
import {
  DocsError,
  canonicalJson,
  documentMarkdown,
  type Document,
  resolveOrder,
  createCompiler,
} from "@docs-sdk-dev/core"
import {
  capture,
  captureExpected,
  digest,
  loadProject,
  materializeSnapshot,
  project,
  projectPath,
  replaceSnapshotInput,
  toolchainState,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import { publicationTargets, type PublicationConfig } from "@docs-sdk-dev/node/internal/publication"
import {
  checkSourceReview,
  commitReviewedSource,
  sourceReview,
  withSourceLock,
} from "@docs-sdk-dev/node/internal/authoring"
import { moveOrder, writeOrder } from "./move.js"
import {
  preparePublication,
  publicationOptions,
  siteBasePath,
  siteRoot,
  withDelivery,
} from "./web.js"
import { chunkOffset, utf8ChunkEnd } from "./read-chunk.js"

type Request = {
  schemaVersion: 1
  binding: string
  expectedSnapshot: string
  artifactDiff?: boolean
  operation: { type: "section.move"; section: string; before: string }
}
type Plan = {
  binding: string
  file: string
  beforeRevision: string
  afterRevision: string
  snapshot: string
  candidate: string
  impact?: ImpactRow[]
  artifactChanges?: ArtifactChange[]
  inputs?: { path: string; revision: string }[]
  environmentRevision?: string
  original?: string
  markdown?: Record<string, Partial<Record<PlanSide, string>>>
}
type ArtifactChange = {
  path: string
  change: "added" | "modified" | "removed"
  before?: ArtifactInventory["files"][string]
  after?: ArtifactInventory["files"][string]
}
type PlanSide = "before" | "after"
type ImpactRow = {
  key: string
  identity: Document["identity"]
  route: string
  changed: boolean
  reason: string
  before: string[]
  after: string[]
}

function templateOperations(binding: { templateOperations?: readonly "section.move"[] }) {
  return binding.templateOperations ?? (["section.move"] as const)
}

function templateTargets(config?: PublicationConfig) {
  const { targets, custom } = publicationTargets(config)
  const standard = (["web", "markdown", "manifest", "semantic", "search"] as const).filter(
    (id) => id === "manifest" || targets.has(id),
  )
  return [...standard, ...Array.from(custom.keys(), (id) => "delivery/" + id)]
}

export async function inspect(root: string, id: string, expectedSnapshot?: string) {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const definition = await loadProject(root, snapshot)
  const input = project(snapshot, definition)
  const { collection, file, ids, config } = await input.binding(id)
  const docs = (await input.compile()).filter((document) => document.binding === id)
  const identifier = { type: "string", pattern: "^[a-z0-9]+(?:[.-][a-z0-9]+)*$" }
  const text = { type: "string" }
  const fragment = {
    oneOf: [
      {
        type: "object",
        required: ["file"],
        additionalProperties: false,
        properties: { file: { type: "string", minLength: 1 } },
      },
      {
        type: "object",
        required: ["markdown"],
        additionalProperties: false,
        properties: { markdown: { type: "string" }, source: { type: "string" } },
      },
      {
        type: "object",
        required: ["include"],
        additionalProperties: false,
        properties: {
          source: text,
          include: {
            oneOf: [
              {
                type: "object",
                required: ["scope", "id"],
                additionalProperties: false,
                properties: {
                  scope: { type: "string", pattern: "^[a-z0-9]+(?:[./-][a-z0-9]+)*$" },
                  id: identifier,
                  section: identifier,
                },
              },
              {
                type: "object",
                required: ["package", "export"],
                additionalProperties: false,
                properties: {
                  package: {
                    type: "string",
                    pattern:
                      "^(?:@[a-zA-Z0-9_~-][a-zA-Z0-9._~-]*/)?[a-zA-Z0-9_~-][a-zA-Z0-9._~-]*$",
                  },
                  export: { type: "string", pattern: "\\S" },
                },
              },
            ],
          },
        },
      },
      {
        type: "object",
        required: ["reference"],
        additionalProperties: false,
        properties: {
          source: text,
          reference: {
            type: "object",
            required: ["entity"],
            additionalProperties: false,
            properties: {
              entity: { type: "string", pattern: "^[a-z][a-z0-9-]*:[^\\s@]+$" },
              select: text,
              factRevision: text,
            },
          },
        },
      },
    ],
  }
  const insert = { oneOf: [fragment, { type: "array", items: fragment }, { type: "null" }] }
  const evidence = (items: Document["provenance"]) =>
    items.map(
      (item) =>
        Object.fromEntries(
          Object.entries(item).filter(([, value]) => value !== undefined),
        ) as typeof item,
    )
  const patch = {
    type: "object",
    additionalProperties: false,
    properties: {
      before: insert,
      after: insert,
      replace: { oneOf: [fragment, { const: false }, { type: "null" }] },
      omit: { type: "boolean" },
      title: { type: ["string", "null"] },
    },
  }
  return {
    schemaVersion: 1,
    binding: id,
    snapshot: snapshot.revision,
    template: {
      id: collection.template.id,
      contractVersion: 1,
      source: collection.template.source,
      definitionRevision: await input.templateRevision(collection.template),
      edit: "source-only",
      sections: collection.template.sections.map(({ id, title, required }) => ({
        id,
        ...(typeof title === "string" && { title }),
        required: required ?? false,
      })),
      ...(collection.template.schema?.jsonSchema && {
        dataSchema: collection.template.schema?.jsonSchema,
      }),
      defaultOrder: ids,
      targets: templateTargets(definition.publication),
      ...(collection.template.contract !== undefined && { contract: collection.template.contract }),
    },
    editable: file
      ? {
          file,
          operations: templateOperations(collection),
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              order: { type: "array", uniqueItems: true, items: { enum: ids } },
              sections: {
                type: "object",
                additionalProperties: false,
                properties: Object.fromEntries(ids.map((id) => [id, patch])),
              },
            },
          },
        }
      : null,
    effectiveOrder: resolveOrder(ids, config.order ?? [], file ?? collection.template.source),
    config,
    consumers: docs.map((doc) => ({
      key: doc.key,
      identity: doc.identity,
      route: doc.route,
      mode: doc.mode,
      ...(doc.customOrder !== undefined && { customOrder: doc.customOrder }),
      omitted: doc.omitted.map((section) => ({
        id: section.id,
        reason: "omit",
        provenance: evidence(section.provenance),
        restore: { field: "sections." + section.id + ".omit", value: false },
      })),
      sections: doc.sections.map((section) => ({
        id: section.id,
        ...(section.title !== undefined && { title: section.title }),
        provenance: evidence(section.artifacts.flatMap((artifact) => artifact.provenance)),
      })),
    })),
  }
}

/** Read the consumers of a binding against a reviewed source snapshot and report. */
export async function inspectPage(
  root: string,
  {
    binding,
    expectedSnapshot,
    limit = 25,
    cursor,
  }: {
    binding: string
    expectedSnapshot?: string
    limit?: number
    cursor?: string
  },
) {
  const result = await inspect(root, binding, expectedSnapshot)
  const reportRevision = digest(canonicalJson(result))
  const invalid = () =>
    new DocsError(
      "DOCS_TEMPLATE_CURSOR",
      "Invalid or stale template inspector cursor. Restart the inspection.",
      { field: "input.cursor" },
    )
  const offset = chunkOffset(cursor, reportRevision, invalid)
  const { snapshot, template, consumers } = result
  if (offset > 0 && offset >= consumers.length) throw invalid()
  const end = Math.min(consumers.length, offset + limit)
  return {
    binding,
    snapshot,
    templateId: template.id,
    reportRevision,
    total: consumers.length,
    consumers: consumers.slice(offset, end),
    ...(end < consumers.length && { nextCursor: reportRevision + ":" + end }),
  }
}

export async function plan(root: string, request: Request) {
  let moduleDirectory: string | undefined
  try {
    if (
      request?.schemaVersion !== 1 ||
      typeof request.binding !== "string" ||
      typeof request.expectedSnapshot !== "string" ||
      request.operation?.type !== "section.move" ||
      (request.artifactDiff !== undefined && typeof request.artifactDiff !== "boolean") ||
      typeof request.operation.section !== "string" ||
      typeof request.operation.before !== "string"
    ) {
      throw new DocsError(
        "DOCS_TEMPLATE_INVALID_CONFIG",
        "Expected a version 1 section.move request.",
      )
    }
    const snapshot = await capture(root)
    if (snapshot.revision !== request.expectedSnapshot)
      throw new DocsError("DOCS_PLAN_STALE", "Inspect the current project before planning.")
    const { toolchain } = toolchainState(snapshot.files)
    if (!toolchain)
      throw new DocsError(
        "DOCS_PLAN_INCOMPLETE",
        "Expected a Bun, npm, pnpm or Yarn lockfile to validate the toolchain.",
      )
    const definition = await loadProject(root, snapshot)
    const fragments: Parameters<typeof createCompiler>[1] = new Map()
    const input = project(snapshot, definition, undefined, fragments)
    const { collection, file, ids, config } = await input.binding(request.binding)
    if (!file)
      throw new DocsError(
        "DOCS_TEMPLATE_SOURCE_ONLY",
        "This template has no editable JSON binding.",
      )
    if (!templateOperations(collection).includes(request.operation.type))
      throw new DocsError(
        "DOCS_TEMPLATE_OPERATION_DENIED",
        "This binding does not allow section.move.",
        { source: file, field: "templateOperations" },
      )
    await projectPath(root, file)
    const original = await input.read(file)
    if (digest(original.text) !== original.revision)
      throw new DocsError(
        "DOCS_TEMPLATE_INVALID_CONFIG",
        "The binding configuration must be valid UTF-8.",
        { source: file },
      )
    const order = resolveOrder(ids, config.order ?? [], file)
    const next = moveOrder(ids, order, request.operation.section, request.operation.before, file)
    if (JSON.stringify(order) === JSON.stringify(next)) return { status: "no_changes" as const }
    const candidate = writeOrder(original.text, next)
    const before = await input.compile()
    const candidateSnapshot = replaceSnapshotInput(snapshot, file, candidate)
    const state = resolve(root, ".docs-sdk")
    await mkdir(state, { recursive: true })
    moduleDirectory = await mkdtemp(resolve(state, "candidate-"))
    await materializeSnapshot(moduleDirectory, candidateSnapshot, root)
    const updatedDefinition = await loadProject(root, candidateSnapshot, undefined, false, {
      moduleDirectory,
    })
    const updated = project(candidateSnapshot, updatedDefinition, undefined, fragments)
    const after = await updated.compile()
    const shared = new Set([...input.bindingsForFile(file), ...updated.bindingsForFile(file)])
    const beforeByKey = new Map(before.map((document) => [document.key, document]))
    const afterByKey = new Map(after.map((document) => [document.key, document]))
    const impact: ImpactRow[] = []
    const markdown: NonNullable<Plan["markdown"]> = Object.create(null)
    const prefix = (url?: string) => (url === undefined ? "" : siteBasePath(siteRoot(url)))
    const beforePrefix = prefix(definition.site?.url)
    const afterPrefix = prefix(updatedDefinition.site?.url)
    const mount =
      beforePrefix || afterPrefix
        ? (await import("@docs-sdk-dev/node/internal/web-serving")).mountMarkdown
        : undefined
    const projectMarkdown = (document: Document | undefined, basePath: string) => {
      if (!document) return undefined
      const text = documentMarkdown(document)
      return mount && basePath ? mount(text, basePath) : text
    }
    for (const key of new Set([...beforeByKey.keys(), ...afterByKey.keys()])) {
      const previous = beforeByKey.get(key),
        next = afterByKey.get(key)
      const document = next ?? previous!
      const structureChanged = !previous || !next || canonicalJson(previous) !== canonicalJson(next)
      const compareMarkdown = structureChanged || beforePrefix !== afterPrefix
      const beforeText = compareMarkdown ? projectMarkdown(previous, beforePrefix) : undefined
      const afterText = compareMarkdown ? projectMarkdown(next, afterPrefix) : undefined
      const markdownChanged = beforeText !== afterText
      const changed = structureChanged || markdownChanged
      if (!changed && !(document.binding && shared.has(document.binding))) continue
      if (markdownChanged) markdown[key] = { before: beforeText, after: afterText }
      const beforeOrder = previous?.sections.map((section) => section.id) ?? []
      const afterOrder = next?.sections.map((section) => section.id) ?? []
      const reason = !previous
        ? "document-added"
        : !next
          ? "document-removed"
          : changed
            ? JSON.stringify(beforeOrder) !== JSON.stringify(afterOrder)
              ? "section-order"
              : "document-changed"
            : document.mode === "replacement"
              ? "whole-page-replacement"
              : document.customOrder
                ? "entry-order-override"
                : "same-output"
      impact.push({
        key,
        identity: document.identity,
        route: document.route,
        changed,
        reason,
        before: beforeOrder,
        after: afterOrder,
      })
    }
    async function deliver(inputs: Snapshot, documents: Document[], config: typeof definition) {
      let inventory: ArtifactInventory | undefined
      const options = publicationOptions(config)
      await withDelivery(root, inputs, documents, options, async (output, web) => {
        inventory = (await preparePublication(output, web, inputs, documents, options)).inventory
      })
      return inventory!
    }
    const afterInventory = await deliver(candidateSnapshot, after, updatedDefinition)
    let artifactChanges: ArtifactChange[] | undefined
    if (request.artifactDiff) {
      const beforeInventory = await deliver(snapshot, before, definition)
      const changes = diffArtifacts(beforeInventory, afterInventory)
      artifactChanges = []
      for (const change of ["added", "modified", "removed"] as const)
        for (const path of changes[change])
          artifactChanges.push({
            path,
            change,
            before: beforeInventory.files[path],
            after: afterInventory.files[path],
          })
    }
    if ((await capture(root)).revision !== snapshot.revision)
      throw new DocsError("DOCS_PLAN_STALE", "Sources changed during validation.")
    const payload: Plan = {
      binding: request.binding,
      file,
      beforeRevision: original.revision,
      afterRevision: digest(candidate),
      snapshot: snapshot.revision,
      candidate,
      original: original.text,
      markdown,
      impact,
      ...(artifactChanges && { artifactChanges }),
      inputs: Array.from(snapshot.files, ([path, file]) => ({ path, revision: file.revision })),
      ...(snapshot.environment && { environmentRevision: snapshot.environment.revision }),
    }
    const serialized = JSON.stringify(payload)
    const id = digest(serialized)
    const directory = resolve(root, ".docs-sdk/plans")
    await mkdir(directory, { recursive: true })
    const saved = resolve(directory, id + ".json")
    const temporary = saved + "-" + randomUUID()
    await writeFile(temporary, serialized, { flag: "wx" })
    try {
      await rename(temporary, saved)
    } finally {
      await rm(temporary, { force: true })
    }
    const counts = Object.fromEntries(
      ["whole-page-replacement", "entry-order-override", "same-output"].map((reason) => [
        reason,
        impact.filter((document) => document.reason === reason).length,
      ]),
    )
    return {
      planId: id,
      sourceReview: sourceReview(file, original.text, candidate, snapshot.revision),
      status: "ready" as const,
      write: { file, beforeRevision: payload.beforeRevision, afterRevision: payload.afterRevision },
      preconditions: { readSetDigest: snapshot.revision, toolchainRevision: toolchain },
      validation: {
        mode: "full",
        requiredTargets: templateTargets(updatedDefinition.publication),
        errors: 0,
      },
      impact: {
        coverage: "complete",
        considered: impact.length,
        changed: impact.filter((document) => document.changed).length,
        unchanged: impact.filter((document) => !document.changed).length,
        unchangedByReason: counts,
        preview: impact.slice(0, 25),
        omittedFromPreview: Math.max(0, impact.length - 25),
      },
      diff: {
        configuration: { before: config.order ?? null, after: next },
        ...(artifactChanges && { artifacts: artifactChanges.length }),
      },
    }
  } catch (error) {
    const diagnostic =
      error instanceof DocsError
        ? error.diagnostic()
        : { code: "DOCS_PLAN_INCOMPLETE", severity: "error", message: String(error) }
    return {
      status:
        error instanceof DocsError && error.code !== "DOCS_PLAN_INCOMPLETE"
          ? "invalid"
          : "incomplete",
      diagnostics: [diagnostic],
    }
  } finally {
    if (moduleDirectory) await rm(moduleDirectory, { recursive: true, force: true })
  }
}

async function readPlan(root: string, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id))
    throw new DocsError("DOCS_PLAN_UNKNOWN", "Provide a valid plan ID.")
  const state = resolve(root, ".docs-sdk")
  let bytes: Uint8Array
  try {
    bytes = await readFile(resolve(state, "plans", id + ".json"))
  } catch {
    throw new DocsError("DOCS_PLAN_UNKNOWN", "Plan is unavailable. Run plan again.")
  }
  if (digest(bytes) !== id) throw new DocsError("DOCS_PLAN_UNKNOWN", "Plan digest does not match.")
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as Plan
}

function checkPage(offset: number, limit: number) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Expected a nonnegative offset and a limit from 1 to 100.",
    )
}

export async function preview(root: string, id: string, offset = 0, limit = 25) {
  checkPage(offset, limit)
  const { impact } = await readPlan(root, id)
  if (!impact)
    throw new DocsError(
      "DOCS_PLAN_INCOMPLETE",
      "This older plan has no saved preview. Generate a new plan to review its impact.",
    )
  return planPage(id, impact, offset, limit)
}

function planPage<T>(id: string, entries: T[], offset: number, limit: number) {
  const rows = entries.slice(offset, offset + limit)
  return {
    planId: id,
    total: entries.length,
    offset,
    rows,
    nextOffset: offset + rows.length < entries.length ? offset + rows.length : null,
  }
}

export async function planArtifacts(root: string, id: string, offset = 0, limit = 25) {
  checkPage(offset, limit)
  const { artifactChanges } = await readPlan(root, id)
  if (!artifactChanges)
    throw new DocsError(
      "DOCS_PLAN_INCOMPLETE",
      "Request artifactDiff in a new template plan to compare its delivery outputs.",
    )
  return planPage(id, artifactChanges, offset, limit)
}

export async function planInputs(root: string, id: string, offset = 0, limit = 25) {
  checkPage(offset, limit)
  const { inputs, snapshot, environmentRevision } = await readPlan(root, id)
  if (!inputs)
    throw new DocsError(
      "DOCS_PLAN_INCOMPLETE",
      "This plan predates saved input revisions. Generate a new plan to inspect its inputs.",
    )
  return {
    ...planPage(id, inputs, offset, limit),
    snapshot,
    ...(environmentRevision && { environmentRevision }),
  }
}

export type TemplateContentRequest = {
  planId: string
  side: PlanSide
  cursor?: string
  maxBytes?: number
} & ({ target: "configuration"; key?: never } | { target: "markdown"; key: string })

/** Read the bytes recorded by the plan, independent of later edits or project code. */
export async function readPlanContent(
  root: string,
  { planId, side, target, key, cursor, maxBytes = 8192 }: TemplateContentRequest,
) {
  if (target === "configuration" && key !== undefined)
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "A document key selects Markdown, not the binding configuration.",
      { field: "input.key" },
    )
  const plan = await readPlan(root, planId)
  const hasView =
    target === "configuration"
      ? side === "after" || plan.original !== undefined
      : plan.markdown !== undefined
  if (!hasView)
    throw new DocsError(
      "DOCS_PLAN_INCOMPLETE",
      "This plan predates saved content. Generate a new plan to review it.",
    )
  let content: string | undefined
  if (target === "configuration") content = side === "before" ? plan.original : plan.candidate
  else if (plan.markdown && Object.hasOwn(plan.markdown, key)) content = plan.markdown[key]?.[side]
  if (content === undefined)
    throw new DocsError(
      "DOCS_PLAN_CONTENT",
      "This plan has no changed Markdown for the requested document and side.",
      { field: "input.key" },
    )
  const bytes = Buffer.from(content)
  const revision = digest(bytes)
  if (
    target === "configuration" &&
    revision !== (side === "before" ? plan.beforeRevision : plan.afterRevision)
  )
    throw new DocsError(
      "DOCS_PLAN_UNKNOWN",
      "The saved configuration does not match its recorded revision.",
    )
  const scope = digest(canonicalJson([planId, target, side, key]))
  const invalid = () =>
    new DocsError("DOCS_PLAN_CURSOR", "Invalid saved plan content cursor. Restart the read.", {
      field: "input.cursor",
    })
  const offset = chunkOffset(cursor, scope, invalid)
  if (offset && (offset >= bytes.length || (bytes[offset]! & 0xc0) === 0x80)) throw invalid()
  const remaining = bytes.subarray(offset)
  const end = utf8ChunkEnd(remaining, maxBytes)
  return {
    planId,
    target,
    side,
    revision,
    bytes: bytes.length,
    ...(target === "configuration" ? { file: plan.file } : { key }),
    text: remaining.toString("utf8", 0, end),
    ...(end < remaining.length && { nextCursor: scope + ":" + (offset + end) }),
  }
}

/** Explain one failing precondition from the same captured bytes apply checked. */
function stalePlan(saved: Plan, current: Snapshot) {
  const code = "DOCS_PLAN_STALE"
  if (saved.inputs) {
    for (const { path, revision } of saved.inputs) {
      const file = current.files.get(path)
      if (!file)
        return new DocsError(
          code,
          "A reviewed input is missing from the project snapshot. Inspect and plan again.",
          { source: path },
        )
      if (file.revision !== revision)
        return new DocsError(
          code,
          "A reviewed input changed after planning. Inspect and plan again.",
          { source: path },
        )
    }
    if (current.files.size > saved.inputs.length) {
      const reviewed = new Set(saved.inputs.map((input) => input.path))
      for (const path of current.files.keys())
        if (!reviewed.has(path))
          return new DocsError(
            code,
            "The project snapshot includes a new input. Inspect and plan again.",
            { source: path },
          )
    }
    if (saved.environmentRevision !== current.environment?.revision)
      return new DocsError(
        code,
        "The declared environment changed after planning. Inspect and plan again.",
        { field: "environment" },
      )
  }
  return new DocsError(
    code,
    "Project inputs or membership changed after planning. Inspect and plan again.",
  )
}

export async function apply(root: string, id: string) {
  const saved = await readPlan(root, id)
  return withSourceLock(root, async () => {
    const snapshot = await capture(root)
    const current = snapshot.files.get(saved.file)
    if (!current)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "The target is missing from the project snapshot.",
        { source: saved.file },
      )
    await projectPath(root, saved.file)
    const transition = sourceReview(saved.file, current.text, saved.candidate, snapshot.revision)
    if (
      checkSourceReview(transition, { candidateRevision: saved.afterRevision }) ===
      "already_current"
    )
      return { status: "already_current", sourceApplied: false, artifactsPublished: false }
    if (transition.sourceRevision !== saved.beforeRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed after planning.", {
        source: saved.file,
      })
    if (snapshot.revision !== saved.snapshot) throw stalePlan(saved, snapshot)
    const { file } = await project(snapshot, await loadProject(root, snapshot)).binding(
      saved.binding,
    )
    if (file !== saved.file)
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        "Plan target or candidate revision does not match.",
      )
    await commitReviewedSource(
      root,
      saved.file,
      saved.beforeRevision,
      saved.candidate,
      saved.snapshot,
    )
    return { status: "applied", sourceApplied: true, artifactsPublished: false }
  })
}
