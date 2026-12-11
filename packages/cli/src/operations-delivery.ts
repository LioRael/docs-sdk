import type { HostOperation } from "./operations-contracts.js"
import {
  buildPhases,
  startBuildPhase,
  type BuildPhaseProfile,
} from "@docs-sdk-dev/node/internal/build-phases"
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises"
import { basename, resolve } from "node:path"
import {
  defineOperation,
  DocsError,
  type JsonSchema,
  type ProjectionCache,
} from "@docs-sdk-dev/core"
import type { createPageAssemblyCache } from "@docs-sdk-dev/node/internal/project"
import { type OutputBuilders } from "./web.js"

import { offset, snapshotPinInput, sha256, text } from "./operations-schemas.js"
import { type Host } from "./operations-contracts.js"

const buildCacheStats: JsonSchema = {
  type: "object",
  required: ["hits", "misses"],
  properties: { hits: offset, misses: offset },
}

const profiledBuildInput = {
  ...snapshotPinInput,
  properties: { ...snapshotPinInput.properties, profile: { type: "boolean" } },
} satisfies JsonSchema

const buildPhaseTimings: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [...buildPhases],
  properties: Object.fromEntries(
    buildPhases.map((phase) => [phase, { type: "number", minimum: 0 }]),
  ),
}

async function captureBuildInputs(root: string, expectedSnapshot?: string, profile?: boolean) {
  const { captureExpected } = await import("@docs-sdk-dev/node/internal/project")
  const phasesMs: BuildPhaseProfile | undefined = profile ? {} : undefined
  const captured = startBuildPhase(phasesMs, "capture")
  const snapshot = await captureExpected(root, expectedSnapshot)
  captured?.()
  return { snapshot, phasesMs }
}

const deploymentInput: JsonSchema = {
  type: "object",
  required: ["target"],
  additionalProperties: false,
  properties: {
    target: { enum: ["static", "node", "vercel", "cloudflare"] },
    revision: sha256,
    hybrid: { type: "boolean" },
  },
}

const deploymentOutput: JsonSchema = {
  type: "object",
  required: [
    "directory",
    "publicDirectory",
    "target",
    "buildRevision",
    "inventoryRevision",
    "hybrid",
  ],
  properties: {
    directory: text,
    publicDirectory: text,
    serverDirectory: text,
    target: { enum: ["static", "node", "vercel", "cloudflare"] },
    buildRevision: sha256,
    inventoryRevision: sha256,
    hybrid: { type: "boolean" },
  },
}

export async function buildSite(
  root: string,
  projections?: ProjectionCache,
  assemblies?: ReturnType<typeof createPageAssemblyCache>,
  builders: OutputBuilders = {},
  sourceHost: import("@docs-sdk-dev/node/internal/project").SourceHostOptions = {},
) {
  const { buildProjectSnapshot } = await import("./site-host.js")
  const { capture } = await import("@docs-sdk-dev/node/internal/project")
  return buildProjectSnapshot(root, await capture(root, sourceHost.sourceAccess), {
    projections,
    assemblies,
    builders,
    sourceHost,
  })
}

export const deliveryOperations: readonly HostOperation[] = [
  defineOperation({
    id: "module.publish",
    version: 1,
    reads: ["sources", "output"],
    projectCode: "required",
    summary:
      "Publish declared public document exports to a local content-addressed release in dist/docs.",
    effect: "write",
    changes: ["output", "host-state"],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["directory", "inventoryRevision", "buildRevision", "software"],
      properties: {
        directory: text,
        inventoryRevision: sha256,
        buildRevision: sha256,
        software: {
          type: "object",
          required: ["name", "version"],
          properties: { name: text, version: text },
        },
      },
    },
    async run({ expectedSnapshot }: { expectedSnapshot?: string }, { root }: Host) {
      const { publishDocumentation } = await import("./dependency.js")
      return publishDocumentation({ root, expectedSnapshot, output: resolve(root, "dist/docs") })
    },
  }),
  defineOperation({
    id: "docs.build",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Compile the project and publish HTML, Markdown, manifest and indexes atomically, optionally with a request-time Site renderer.",
    effect: "write",
    changes: ["output", "host-state"],
    idempotent: false,
    input: {
      ...profiledBuildInput,
      properties: { ...profiledBuildInput.properties, ssr: { type: "boolean" } },
    },
    output: {
      type: "object",
      required: [
        "snapshotRevision",
        "buildRevision",
        "inventoryRevision",
        "documents",
        "directory",
      ],
      properties: {
        snapshotRevision: sha256,
        buildRevision: sha256,
        inventoryRevision: sha256,
        documents: offset,
        directory: text,
        serverDirectory: text,
        projectionCache: buildCacheStats,
        searchTextCache: buildCacheStats,
        semanticShardCache: buildCacheStats,
        phasesMs: buildPhaseTimings,
      },
    },
    async run(
      {
        expectedSnapshot,
        ssr,
        profile,
      }: { expectedSnapshot?: string; ssr?: boolean; profile?: boolean },
      { root, signal }: Host,
    ) {
      const { snapshot, phasesMs } = await captureBuildInputs(root, expectedSnapshot, profile)
      const { buildProjectSnapshot } = await import("./site-host.js")
      return buildProjectSnapshot(root, snapshot, {
        sourceHost: { signal },
        ssr,
        phasesMs,
        experimentalMarkdown: true,
      })
    },
  }),
  defineOperation({
    id: "docs.deploy.prepare",
    version: 1,
    reads: ["output", "host-state"],
    projectCode: "none",
    summary: "Stage a verified local publication for a static host, Node, Vercel or Cloudflare.",
    effect: "write",
    changes: ["output"],
    idempotent: true,
    input: deploymentInput,
    output: deploymentOutput,
    async run(
      input: import("@docs-sdk-dev/node/internal/deployment").DeploymentInput,
      { root }: Host,
    ) {
      const { prepareDeployment } = await import("@docs-sdk-dev/node/internal/deployment")
      return prepareDeployment(root, input)
    },
  }),
  defineOperation({
    id: "docs.deploy.verify",
    version: 1,
    reads: ["output", "host-state"],
    projectCode: "none",
    summary:
      "Verify a staged deployment and its pinned public publication without loading project code.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: deploymentInput,
    output: deploymentOutput,
    async run(
      input: import("@docs-sdk-dev/node/internal/deployment").DeploymentInput,
      { root }: Host,
    ) {
      const { verifyDeployment } = await import("@docs-sdk-dev/node/internal/deployment")
      return verifyDeployment(root, input)
    },
  }),
  defineOperation({
    id: "docs.prepare-web",
    version: 1,
    reads: ["sources"],
    projectCode: "required",
    summary:
      "Compile the public Web publication and, with privateOutput, a separate server-only publication for request authorization.",
    effect: "write",
    changes: ["host-state"],
    idempotent: true,
    input: {
      ...snapshotPinInput,
      properties: { ...snapshotPinInput.properties, privateOutput: text },
    },
    output: {
      type: "object",
      required: ["file", "documents", "buildRevision"],
      properties: { file: text, documents: offset, buildRevision: sha256 },
    },
    async run(
      { expectedSnapshot, privateOutput }: { expectedSnapshot?: string; privateOutput?: string },
      { root }: Host,
    ) {
      const { writeWebPublication } = await import("@docs-sdk-dev/node/internal/web-build")
      return writeWebPublication(root, undefined, expectedSnapshot, { privateOutput })
    },
  }),
  defineOperation({
    id: "docs.build.isolated",
    version: 1,
    reads: ["sources"],
    projectCode: "required",
    summary:
      "Build an independently pinned publication and caches in a fresh private run directory for verification.",
    effect: "write",
    changes: ["host-state"],
    idempotent: false,
    input: profiledBuildInput,
    output: {
      type: "object",
      required: [
        "run",
        "directory",
        "snapshotRevision",
        "buildRevision",
        "inventoryRevision",
        "documents",
      ],
      properties: {
        run: text,
        directory: text,
        snapshotRevision: sha256,
        buildRevision: sha256,
        inventoryRevision: sha256,
        documents: offset,
        phasesMs: buildPhaseTimings,
      },
    },
    async run(
      { expectedSnapshot, profile }: { expectedSnapshot?: string; profile?: boolean },
      { root }: Host,
    ) {
      const { snapshot, phasesMs } = await captureBuildInputs(root, expectedSnapshot, profile)
      const base = resolve(await realpath(root), ".docs-sdk")
      await mkdir(base, { recursive: true })
      if ((await realpath(base)) !== base)
        throw new DocsError("DOCS_RUN_DIRECTORY", "Expected a local private build directory.")
      const state = await mkdtemp(resolve(base, "isolated-"))
      try {
        const { buildProjectSnapshot } = await import("./site-host.js")
        const result = await buildProjectSnapshot(root, snapshot, {
          stateRoot: state,
          phasesMs,
          experimentalMarkdown: true,
        })
        const run = basename(state)
        return { ...result, run, directory: ".docs-sdk/" + run + "/dist/site" }
      } catch (error) {
        await rm(state, { recursive: true, force: true })
        throw error
      }
    },
  }),
]
