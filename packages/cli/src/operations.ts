import { projectReadingChoices } from "@docs-sdk-dev/reader"
import { buildProjectSnapshot } from "./site-host.js"
import {
  buildPhases,
  startBuildPhase,
  type BuildPhaseProfile,
} from "@docs-sdk-dev/node/internal/build"
import {
  createResourceRuntime,
  type DerivationPlan,
  type MaterializedResource,
  type ResourcePublisher,
  type ResourceVariant,
} from "@docs-sdk-dev/core/resources"
import {
  applySourceResource,
  previewSourceResource,
  type SourceResource,
} from "@docs-sdk-dev/node/internal/registry-source"
import { diagnose } from "./diagnostics.js"
import {
  applyScaffold,
  previewScaffold,
  type ScaffoldInput,
} from "@docs-sdk-dev/node/internal/scaffold"
import { retrievalHit } from "@docs-sdk-dev/reader/retrieval"
import type { InstallationRead } from "@docs-sdk-dev/reader/node"
import {
  contextualSearch,
  readingContext,
  validateContext,
  availableContextValues,
} from "@docs-sdk-dev/reader"
import { listCatalog, type RegistryLocation } from "@docs-sdk-dev/node/internal/registry-catalog"
import { installRegistryItem, type RegistryInstall } from "./registry-install.js"
import {
  listRegistry,
  previewRegistry,
  applyRegistry,
  type RegistryInput,
} from "@docs-sdk-dev/node/internal/template-registry"
import { appendFile, mkdir, mkdtemp, readFile, realpath, rm } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { basename, isAbsolute, relative, resolve, sep } from "node:path"
import {
  canonicalJson,
  documentEntityId,
  sectionEntityId,
  variantId,
  relationTypes,
  defineOperation,
  DocsError,
  executeOperation,
  validateSchema,
  type AuditRecord,
  type Context,
  type Identity,
  type JsonSchema,
  type ReadSource,
  type ProjectionCache,
  type RelationType,
  type Operation,
  type OperationEffect,
  type OperationRequest,
} from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import {
  sharedPageContext,
  createReader,
  documentKey,
  createSemanticLoader,
  openPinnedReader,
} from "@docs-sdk-dev/reader"
import { createSearch, type SearchIndex } from "@docs-sdk-dev/reader/search"
import {
  evaluateRetrieval,
  evaluateAnswers,
  type EvaluationAnswers,
  type RetrievalDataset,
} from "@docs-sdk-dev/core"
import { applyNavigation, previewNavigation } from "./navigation-edit.js"
import {
  applyBlock,
  applyContentUpgrade,
  inspectBlocks,
  previewBlock,
  previewContentUpgrade,
  readBlock,
  replaceContentJson,
} from "./block-edit.js"
import { applyFragment, previewFragment } from "./fragment-edit.js"
import { applyMdx, inspectMdx, previewMdx } from "./mdx-preview.js"
import { migrationFrameworks } from "./framework-migration.js"
import { updateGitSource } from "@docs-sdk-dev/node/internal/source-operations"
import { check, checkPage } from "./check.js"
import {
  confirmDerivations,
  planDerivationConfirmation,
  reportDerivations,
} from "@docs-sdk-dev/node"
import { derivationsPage } from "./derivations.js"
import { migrateDerivations } from "./derivation-migration.js"
import {
  diffPublicationPage,
  diffPublications,
  type PublicationDiffSection,
} from "./publication-diff.js"
import { publicationHistory, rollbackPublication } from "@docs-sdk-dev/node/internal/publications"
import { readArtifactRange, verifySite } from "@docs-sdk-dev/node/internal/artifacts"
import { impact, impactPage, impactSections, type ImpactSection } from "./impact.js"
import {
  applyMigration,
  migrateDocumentation,
  migrationFile,
  migrationPage,
  type MigrationSection,
} from "./migrate.js"
import { chunkOffset, utf8ChunkEnd } from "./read-chunk.js"
import {
  capture,
  captureExpected,
  digest,
  loadProject,
  withProjectCode,
  project,
  type createPageAssemblyCache,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import {
  apply,
  inspect,
  inspectPage,
  plan,
  planArtifacts,
  planInputs,
  preview,
  readPlanContent,
} from "./templates.js"
import {
  type OutputBuilders,
  assetFiles,
  checkSite,
  siteSettings,
  validateSemantics,
} from "./web.js"

/**
 * A published site that read operations consult instead of the project's `dist/site`, such as a deployed static site.
 * Every read it returns is verified against the artifact inventory of the publication it opened.
 */
export interface PublicationSource {
  /** Open the active publication. With an inventory SHA-256, refuse any other active publication. */
  open(
    expectedInventoryRevision?: string,
  ): Promise<Awaited<ReturnType<typeof openPinnedReader>> & { inventoryRevision: string }>
}
export interface Host {
  root: string
  signal?: AbortSignal
  publication?: PublicationSource
}

const none: JsonSchema = { type: "object", additionalProperties: false }
const text: JsonSchema = { type: "string", minLength: 1 }
interface InstalledQuery {
  package?: string
  export?: string
  intent?: string
  providers?: string[]
  context?: Context
}
interface ContextBatch {
  from: string[]
  queries: InstalledQuery[]
  view?: "sources" | "full"
}

async function installedDirectory(
  host: Host,
  from = ".",
  onInstallation?: (read: InstallationRead) => void,
) {
  if (host.publication)
    throw new DocsError(
      "DOCS_CONTEXT_REMOTE",
      "Installed packages and integration guides are read from a local project, not a published site.",
      { field: "input" },
    )
  const base = await realpath(host.root)
  const directory = await realpath(resolve(base, from))
  const path = relative(base, directory)
  if (path === ".." || path.startsWith(".." + sep) || isAbsolute(path))
    throw new DocsError(
      "DOCS_CONTEXT_DIRECTORY",
      "The consumer directory must be inside the project.",
      { field: "input.from" },
    )
  const options = {
    projectRoot: base,
    onInstallation,
    remoteBases: process.env.DOCS_SDK_REMOTE_BASE ? [process.env.DOCS_SDK_REMOTE_BASE] : [],
  }

  return { directory, options }
}

async function installedContext(
  location: Awaited<ReturnType<typeof installedDirectory>>,
  input: InstalledQuery,
) {
  const { directory, options } = location
  const requested = input.context ?? {}
  const loadLinker = () =>
    import("@docs-sdk-dev/linker").catch((error) => {
      if (
        error?.code === "ERR_MODULE_NOT_FOUND" &&
        error.message.startsWith("Cannot find package '@docs-sdk-dev/linker'")
      )
        throw new DocsError(
          "DOCS_LINKER_MISSING",
          "Install @docs-sdk-dev/linker alongside the CLI to resolve document imports and integration guides.",
        )
      throw error
    })
  if (input.intent !== undefined) {
    const linker = await loadLinker()
    return linker.resolveIntegration(directory, input.intent, {
      ...options,
      context: requested,
      providers: input.providers!,
    })
  }
  const { discoverDocumentation } = await import("@docs-sdk-dev/reader/node")
  const dependency = await discoverDocumentation(directory, input.package!, options)
  if (dependency.status !== "opened") return dependency
  const content = await dependency.readExport(input.export!, requested)
  if (content.status !== "exact" || !Object.keys(dependency.imports ?? {}).length) return content
  const imports = await (
    await loadLinker()
  ).resolveModuleImports(dependency, { ...options, context: requested })
  return imports.status === "exact"
    ? { ...content, imports }
    : { status: "unresolved-imports", imports }
}

type InstalledResult = Awaited<ReturnType<typeof installedContext>>
type MarkdownEvidence = Extract<InstalledResult, { status: "exact"; kind: "markdown" }>

function sourceText(content: MarkdownEvidence) {
  const { value, ...receipt } = content
  return { ...receipt, markdown: value.markdown, provenance: value.provenance }
}

function sourceView(result: InstalledResult) {
  if (result.status === "exact") {
    if ("guide" in result) return { ...result, guide: sourceText(result.guide) }
    if ("kind" in result && result.kind === "markdown") return sourceText(result)
  }
  return result
}

async function batchContext(host: Host, batch: ContextBatch) {
  const count = batch.from.length * batch.queries.length
  if (!count || count > 64)
    throw new DocsError(
      "DOCS_CONTEXT_BATCH_SIZE",
      "Supply between 1 and 64 consumer/query pairs.",
      { field: "input.batch" },
    )
  const evidence: (InstalledResult | ReturnType<typeof sourceView>)[] = []
  const indices = new Map<string, number>()
  const consumers = []
  for (const from of batch.from) {
    const reads = new Map<string, InstallationRead>()
    const record = (read: InstallationRead) => {
      const relativePath = (path: string) =>
        relative(location.options.projectRoot, path).split(sep).join("/") || "."
      const entry = {
        ...read,
        from: relativePath(read.from),
        ...(read.manifest && { manifest: relativePath(read.manifest) }),
      }
      reads.set(canonicalJson(entry), entry)
    }
    const location = await installedDirectory(
      host,
      from,
      batch.view === "sources" ? record : undefined,
    )
    const results = []
    for (const query of batch.queries) {
      const resolved = await installedContext(location, query)
      const result = batch.view === "sources" ? sourceView(resolved) : resolved
      const key = canonicalJson(result)
      let index = indices.get(key)
      if (index === undefined) {
        index = evidence.length
        indices.set(key, index)
        evidence.push(result)
      }
      results.push(index)
    }
    consumers.push({
      from,
      results,
      ...(batch.view === "sources" && { installations: [...reads.values()] }),
    })
  }
  return { status: "resolved", queries: batch.queries, consumers, evidence }
}

const blockPath: JsonSchema = {
  type: "array",
  items: { type: ["string", "integer"], minimum: 0 },
  description: "Object keys and array indices relative to the block.",
}
const blockAddress = {
  blockId: text,
  blockIndex: {
    type: "integer",
    minimum: 0,
    description: "Position in the inspected source. Requires expectedSourceRevision.",
  },
  expectedSourceRevision: text,
} satisfies Record<string, JsonSchema>
const blockSelector = {
  oneOf: [{ required: ["blockId"] }, { required: ["blockIndex"] }],
  dependentRequired: { blockIndex: ["expectedSourceRevision"] },
}
const reviewedSource = { file: text, snapshot: text, sourceRevision: text, candidateRevision: text }
const paths: JsonSchema = { type: "array", items: text }
const offset: JsonSchema = { type: "integer", minimum: 0 }
const chunkByteLimit: JsonSchema = { type: "integer", minimum: 4, maximum: 65536 }
const mdxElements: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["component", "offset", "attributes"],
    properties: {
      component: { type: "string" },
      offset,
      attributes: {
        type: "array",
        items: {
          type: "object",
          required: ["name", "value", "start", "end"],
          properties: {
            name: text,
            value: { type: "string" },
            start: offset,
            end: offset,
          },
        },
      },
    },
  },
}
const sourceWriteResult: JsonSchema = {
  type: "object",
  required: ["status", "sourceApplied"],
  properties: {
    status: { enum: ["applied", "already_current"] },
    sourceApplied: { type: "boolean" },
  },
  oneOf: [
    { properties: { status: { enum: ["applied"] }, sourceApplied: { enum: [true] } } },
    { properties: { status: { enum: ["already_current"] }, sourceApplied: { enum: [false] } } },
  ],
}
const planPageInput: JsonSchema = {
  type: "object",
  required: ["planId"],
  additionalProperties: false,
  properties: { planId: text, offset, limit: { type: "integer", minimum: 1, maximum: 100 } },
}
const mdxAttributeEdit: JsonSchema = {
  type: "object",
  required: ["type", "offset", "component", "name", "expected", "value"],
  additionalProperties: false,
  properties: {
    type: { enum: ["mdx.attribute"] },
    offset,
    component: text,
    name: text,
    expected: { type: ["string", "null"] },
    value: { type: ["string", "null"] },
  },
}
const context: JsonSchema = { type: "object", additionalProperties: { type: "string" } }
const installedSelectors: JsonSchema[] = [
  {
    required: ["package", "export"],
    additionalProperties: false,
    properties: { package: text, export: text, context },
  },
  {
    required: ["intent", "providers"],
    additionalProperties: false,
    properties: { intent: text, providers: paths, context },
  },
]
const contextBatch: JsonSchema = {
  type: "object",
  required: ["from", "queries"],
  additionalProperties: false,
  description:
    "One to 64 consumer/query pairs. Each consumer's result indices refer to complete deduplicated evidence, in query order.",
  properties: {
    view: { enum: ["full", "sources"] },
    from: paths,
    queries: { type: "array", items: { type: "object", oneOf: installedSelectors } },
  },
}

const sha256: JsonSchema = { type: "string", pattern: "^[0-9a-f]{64}$" }
const buildCacheStats: JsonSchema = {
  type: "object",
  required: ["hits", "misses"],
  properties: { hits: offset, misses: offset },
}
const snapshotPinInput: JsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    expectedSnapshot: {
      ...sha256,
      description: "Require the source snapshot revision returned by docs.validate.",
    },
  },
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
  const phasesMs: BuildPhaseProfile | undefined = profile ? {} : undefined
  const captured = startBuildPhase(phasesMs, "capture")
  const snapshot = await captureExpected(root, expectedSnapshot)
  captured?.()
  return { snapshot, phasesMs }
}

const migrationSource = {
  from: { enum: [...migrationFrameworks], description: "The system to migrate from." },
  source: {
    ...text,
    description:
      "Project-relative content folder. Defaults to the selected framework’s content directory.",
  },
  sourceBasePath: {
    ...text,
    description:
      "Original URL prefix. Docusaurus and Fumadocs default to the selected scope. Other frameworks default to the site root.",
  },
  scope: { ...text, description: "Docs SDK scope for the migrated pages. Default docs." },
  i18n: {
    type: "object",
    required: ["languages", "defaultLanguage"],
    additionalProperties: false,
    description:
      "Fumadocs i18n as defineI18n declares it. Pages become locale editions, and the plan proposes values-style URLs (/fr/docs/page/) in config.",
    properties: {
      languages: {
        type: "array",
        items: text,
        description: 'Language tags, such as ["en", "fr"].',
      },
      defaultLanguage: text,
      parser: {
        enum: ["dot", "dir"],
        description: '"dot" (default): page.fr.mdx files. "dir": one folder per language.',
      },
      hideLocale: {
        enum: ["always", "default-locale", "never"],
        description: "Which Fumadocs URLs omit the language prefix. Default never.",
      },
    },
  },
} satisfies Record<string, JsonSchema>
const sourceLine: JsonSchema = { type: "integer", minimum: 1 }
const migrationRows = {
  pages: {
    type: "object",
    required: [
      "scope",
      "id",
      "title",
      "file",
      "bodyLine",
      "oldUrl",
      "route",
      "group",
      "constructs",
    ],
    properties: {
      scope: text,
      id: text,
      title: { type: "string" },
      description: { type: "string" },
      file: text,
      bodyLine: sourceLine,
      oldUrl: text,
      route: text,
      locale: text,
      group: { type: "string" },
      constructs: {
        type: "array",
        items: {
          type: "object",
          required: ["kind", "name", "supported"],
          properties: {
            kind: { enum: ["jsx", "esm", "expression"] },
            name: { type: "string" },
            line: sourceLine,
            endLine: sourceLine,
            supported: { type: "boolean" },
          },
        },
      },
    },
  },
  diagnostics: {
    type: "object",
    required: ["code", "severity", "source", "message"],
    properties: {
      code: text,
      severity: { enum: ["error", "warning", "info"] },
      source: text,
      line: sourceLine,
      message: text,
      fix: {
        type: "object",
        required: ["line", "from", "to"],
        properties: {
          line: sourceLine,
          from: { type: "string" },
          to: { type: "string" },
          range: {
            type: "object",
            required: ["start", "end"],
            properties: { start: offset, end: offset },
          },
        },
      },
    },
  },
  redirects: { type: "object", required: ["from", "to"], properties: { from: text, to: text } },
  skipped: {
    type: "object",
    required: ["file", "reason"],
    properties: { file: text, reason: text },
  },
  files: {
    type: "object",
    required: ["path", "bytes", "sha256"],
    properties: { path: text, bytes: offset, sha256 },
  },
} satisfies Record<MigrationSection, JsonSchema>
const migrationSummary: JsonSchema = {
  type: "object",
  required: ["pages", "ready", "needsWork", "errors", "warnings"],
  properties: { pages: offset, ready: offset, needsWork: offset, errors: offset, warnings: offset },
}
const migrationOutputFields = {
  target: text,
  sourceBasePath: text,
  planRevision: sha256,
  redirects: { type: "array", items: migrationRows.redirects },
  skipped: { type: "array", items: migrationRows.skipped },
} satisfies Record<string, JsonSchema>
const markdownInventoryPin = {
  ...sha256,
  description:
    "Verify the manifest and selected Markdown against this retained artifact inventory SHA-256.",
}
const buildRevisionPin: JsonSchema = {
  ...text,
  description: "Require this published build revision, as returned by search or document reads.",
}
const semanticRevision: JsonSchema = {
  ...text,
  description: "Require this semantic index revision, as returned by semantic queries.",
}
const semanticPins = {
  expectedRevision: semanticRevision,
  expectedBuildRevision: buildRevisionPin,
  expectedInventoryRevision: {
    ...sha256,
    description:
      "Verify the published manifest and consulted semantic shards against this retained artifact inventory SHA-256.",
  },
}
type SemanticPins = {
  expectedRevision?: string
  expectedBuildRevision?: string
  expectedInventoryRevision?: string
}
const entityInput: JsonSchema = {
  type: "object",
  required: ["id"],
  additionalProperties: false,
  properties: {
    id: { ...text, description: "Entity ID, such as component:components/button." },
    context,
    ...semanticPins,
  },
}

const evidence: JsonSchema = { enum: ["declared", "extracted", "inferred"] }
const provenance: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["source"],
    properties: {
      source: { type: "string" },
      revision: { type: "string" },
      symbol: { type: "string" },
      evidence,
      layer: { enum: ["template", "collection", "entry"] },
      position: { enum: ["before", "body", "after"] },
      range: {
        type: "object",
        required: ["start", "end"],
        properties: { start: { type: "integer" }, end: { type: "integer" } },
      },
      extractor: {
        type: "object",
        required: ["name", "version"],
        properties: { name: { type: "string" }, version: { type: "string" } },
      },
      git: {
        type: "object",
        required: ["source", "commit", "path", "ownership"],
        properties: {
          source: { type: "string" },
          commit: { type: "string" },
          path: { type: "string" },
          ownership: { enum: ["upstream"] },
        },
      },
    },
  },
}
const baselineReceiptSchema: JsonSchema = {
  type: "object",
  required: ["snapshot", "buildRevision"],
  properties: {
    snapshot: sha256,
    buildRevision: text,
    directory: text,
    inventoryRevision: sha256,
  },
}
const contractCheckInput: JsonSchema = {
  ...snapshotPinInput,
  dependentRequired: { against: ["baselinePin"], baselinePin: ["against"] },
  properties: {
    ...snapshotPinInput.properties,
    changed: { type: "boolean" },
    base: {
      ...text,
      description:
        "Git revision for a changed check. Match retained publication inputs or check all entities.",
    },
    against: {
      ...text,
      description:
        "Compare against this published directory instead of the active local build. Requires baselinePin.",
    },
    baselinePin: {
      ...sha256,
      description: "Verified artifact inventory revision of the explicit baseline.",
    },
  },
}
const contractCheckOutput = {
  type: "object",
  required: [
    "schemaVersion",
    "status",
    "checked",
    "summary",
    "findings",
    "scope",
    "snapshotRevision",
  ],
  properties: {
    schemaVersion: { enum: [1] },
    status: { enum: ["pass", "fail"] },
    checked: offset,
    snapshotRevision: sha256,
    baseCommit: text,
    affected: paths,
    scope: {
      type: "object",
      required: ["mode"],
      properties: {
        mode: { enum: ["all", "changed"] },
        reason: text,
        changes: offset,
        entities: offset,
      },
    },
    baseline: baselineReceiptSchema,
    summary: {
      type: "object",
      required: ["errors", "warnings", "waived"],
      properties: { errors: offset, warnings: offset, waived: offset },
    },
    findings: {
      type: "array",
      items: {
        type: "object",
        required: ["contract", "severity", "entity", "message", "evidence"],
        properties: {
          contract: text,
          severity: { enum: ["error", "warning"] },
          entity: text,
          message: { type: "string" },
          evidence: provenance,
          waived: text,
        },
      },
    },
  },
} satisfies JsonSchema
const derivationSelection = {
  ...snapshotPinInput,
  properties: {
    ...snapshotPinInput.properties,
    document: {
      type: ["string", "array"],
      items: text,
      description: "One or more target document identities or variant IDs.",
    },
    scope: { ...text, description: "Target scope and its nested scopes." },
    dimension: { ...text, description: "Target context dimension." },
    context,
    source: { ...text, description: "Source entity identity or variant ID." },
  },
} satisfies JsonSchema
const derivationStatus = { enum: ["missing", "untracked", "stale", "current", "unverifiable"] }
const derivationDomain = { enum: ["authored", "content", "fact"] }
const derivationPin = {
  type: "object",
  required: ["variant", "domain", "version", "revision"],
  properties: {
    variant: text,
    domain: derivationDomain,
    version: { enum: [1] },
    revision: text,
    verification: { enum: ["unverifiable"] },
  },
} satisfies JsonSchema
const derivationInput = {
  ...derivationSelection,
  properties: {
    ...derivationSelection.properties,
    status: derivationStatus,
    requireCurrent: {
      type: "boolean",
      description: "Fail if selected derivations need attention.",
    },
  },
} satisfies JsonSchema
const derivationEndpoint = {
  type: "object",
  required: ["document", "variantId", "context", "domain"],
  properties: {
    document: text,
    variantId: text,
    context,
    domain: derivationDomain,
    revision: text,
    route: text,
    file: text,
  },
} satisfies JsonSchema
const derivationRows = {
  type: "array",
  items: {
    type: "object",
    required: ["status", "target", "source"],
    properties: {
      status: derivationStatus,
      dimension: text,
      missing: { enum: ["source", "target"] },
      target: derivationEndpoint,
      source: derivationEndpoint,
      acknowledged: derivationPin,
    },
  },
} satisfies JsonSchema
const derivationOutput = {
  type: "object",
  required: ["snapshotRevision", "sourceReview", "rows", "summary", "diagnostics"],
  properties: {
    snapshotRevision: sha256,
    rows: derivationRows,
    sourceReview: text,
    status: { enum: ["pass", "fail"] },
    summary: {
      type: "object",
      required: ["missing", "untracked", "stale", "current", "unverifiable"],
      properties: {
        missing: offset,
        untracked: offset,
        stale: offset,
        current: offset,
        unverifiable: offset,
      },
    },
    diagnostics: {
      type: "array",
      items: {
        type: "object",
        required: ["code", "message"],
        properties: { code: text, message: text, severity: text, entity: text, source: text },
      },
    },
  },
} satisfies JsonSchema
const externalReference: JsonSchema = {
  type: "object",
  required: ["project", "inventoryRevision", "entity"],
  properties: { project: text, inventoryRevision: text, entity: text, context },
}
const variant: JsonSchema = {
  type: "object",
  required: ["variantId", "context", "revision", "provenance"],
  properties: {
    variantId: text,
    context,
    revision: text,
    factRevision: text,
    provenanceRevision: text,
    provenance,
    data: { description: "The provider's facts for this variant." },
    externalReferences: { type: "array", items: externalReference },
  },
}
const contexts: JsonSchema = { type: "array", items: context }
const resolutionSchema = (value: JsonSchema): JsonSchema => ({
  type: "object",
  required: ["status"],
  properties: {
    status: { enum: ["exact", "unsupported-context", "ambiguous", "not-found"] },
    value,
    available: contexts,
    candidates: contexts,
  },
  oneOf: [
    { properties: { status: { enum: ["exact"] } }, required: ["value"] },
    { properties: { status: { enum: ["unsupported-context"] } }, required: ["available"] },
    { properties: { status: { enum: ["ambiguous"] } }, required: ["candidates"] },
    { properties: { status: { enum: ["not-found"] } } },
  ],
})
const entityResolution = resolutionSchema(variant)
const relationName = {
  type: "string" as const,
  pattern: `^(?:${relationTypes.join("|")}|[a-z][a-z0-9.-]*/[a-z][a-z0-9-]*)$`,
}

const traceResolution = resolutionSchema({
  type: "array",
  items: {
    type: "object",
    required: ["entity", "type", "variant", "provenance"],
    properties: {
      entity: text,
      type: text,
      variant: text,
      provenance,
      data: { description: "The resolved variant's facts." },
      via: {
        type: "object",
        required: ["relation", "type", "from"],
        properties: {
          relation: text,
          type: relationName,
          from: text,
          fromVariant: text,
        },
      },
    },
  },
})
const relationList: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["id", "type", "source", "target", "evidence", "provenance"],
    properties: {
      id: text,
      type: relationName,
      source: text,
      target: text,
      evidence,
      context,
      targetContext: context,
      order: { type: "number" },
      factRevision: text,
      provenanceRevision: text,
      provenance,
    },
  },
}

const documentIdentity: JsonSchema = {
  type: "object",
  required: ["scope", "id"],
  additionalProperties: false,
  description:
    "A document entity document:<scope>/<id> is read as { scope, id }. dimensions select the edition and must match it exactly.",
  properties: {
    scope: { ...text, description: "Path before the last slash, such as components." },
    id: { ...text, description: "Last path segment, such as disclosure." },
    dimensions: {
      ...context,
      description:
        'The edition, such as { "locale": "fr", "version": "v1" }. Omit for pages without editions.',
    },
  },
}

export async function published(
  root: string,
  expectedBuildRevision?: string,
  expectedInventoryRevision?: string,
) {
  const directory = await realpath(resolve(root, "dist/site")).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
      throw new DocsError("DOCS_BUILD_MISSING", "Build the project before reading it.")
    },
  )
  const dist = resolve(await realpath(root), "dist")
  const local = relative(dist, directory).split(sep).join("/")
  if (local !== "site" && !/^revisions\/[a-f0-9]{64}$/.test(local))
    throw new DocsError(
      "DOCS_ARTIFACT_INTEGRITY",
      "The active publication must be a directory inside dist.",
    )
  const artifactPath = async (file: string) => {
    const path = await realpath(resolve(directory, file))
    const child = relative(directory, path)
    if (!child || child === ".." || child.startsWith(".." + sep) || isAbsolute(child))
      throw new DocsError("DOCS_ARTIFACT_INTEGRITY", "Artifact resolves outside the publication.", {
        source: file,
      })
    return path
  }
  const readBytes = async (file: string) => readFile(await artifactPath(file))
  const readText = async (file: string) => (await readBytes(file)).toString("utf8")
  const publication =
    expectedInventoryRevision === undefined
      ? { manifest: JSON.parse(await readText("manifest.json")) as Manifest, readText, readBytes }
      : await openPinnedReader(expectedInventoryRevision, { sha256: digest, readBytes })
  const { manifest } = publication
  if (expectedBuildRevision !== undefined && manifest.buildRevision !== expectedBuildRevision)
    throw new DocsError(
      "DOCS_BUILD_REVISION",
      "The published build differs from the expected revision.",
      { field: "input.expectedBuildRevision" },
    )
  return { directory, artifactPath, ...publication }
}
/** The publication a read operation consults: the host's source when it has one, otherwise the local build. */
async function publicationFor(
  host: Host,
  expectedBuildRevision?: string,
  expectedInventoryRevision?: string,
) {
  if (!host.publication)
    return published(host.root, expectedBuildRevision, expectedInventoryRevision)
  const publication = await host.publication.open(expectedInventoryRevision)
  if (
    expectedBuildRevision !== undefined &&
    publication.manifest.buildRevision !== expectedBuildRevision
  )
    throw new DocsError(
      "DOCS_BUILD_REVISION",
      "The published build differs from the expected revision.",
      { field: "input.expectedBuildRevision" },
    )
  return publication
}
/** The inventory a read was verified against: the caller's pin, or the one a verifying source opened. */
const verifiedInventory = (publication: object, expectedInventoryRevision?: string) =>
  expectedInventoryRevision ??
  ("inventoryRevision" in publication && typeof publication.inventoryRevision === "string"
    ? publication.inventoryRevision
    : undefined)

async function semantic(
  host: Host,
  { expectedRevision, expectedBuildRevision, expectedInventoryRevision }: SemanticPins,
) {
  const publication = await publicationFor(host, expectedBuildRevision, expectedInventoryRevision)
  const { manifest, readText } = publication
  if (manifest.semantic?.schemaVersion !== 2)
    throw new DocsError(
      "DOCS_SEMANTIC_MISSING",
      "This build has no sharded semantic index. Rebuild with this version.",
    )
  const reader = createSemanticLoader(manifest.semantic, readText, { digest })
  if (expectedRevision !== undefined && reader.revision !== expectedRevision)
    throw new DocsError(
      "DOCS_SEMANTIC_REVISION",
      "The published semantic index differs from the expected revision.",
      { field: "input.expectedRevision" },
    )
  const inventoryRevision = verifiedInventory(publication, expectedInventoryRevision)
  const receipt = {
    revision: reader.revision,
    ...(inventoryRevision !== undefined && { inventoryRevision }),
  }
  return { reader, receipt }
}

/** The last ranked index, keyed by its content digest, so a long-lived host parses an unchanged index once. */
let rankedIndex:
  { revision: string; entries: number; search: ReturnType<typeof createSearch> } | undefined

async function searchIndex(
  host: Host,
  expectedBuildRevision?: string,
  expectedInventoryRevision?: string,
) {
  const publication = await publicationFor(host, expectedBuildRevision, expectedInventoryRevision)
  const { manifest } = publication
  if (!manifest.search)
    throw new DocsError(
      "DOCS_SEARCH_MISSING",
      "This build has no search index. Rebuild with this version.",
    )
  const { path, revision, entries } = manifest.search
  const invalid = (message: string) =>
    new DocsError("DOCS_SEARCH_INVALID", message, { source: path })
  if (
    typeof path !== "string" ||
    /[:\\?#%]/.test(path) ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw invalid("Expected a publication-relative search index path.")
  const readBytes = publication.readBytes(path)
  const bytes = await readBytes.catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw invalid("Published search index is missing.")
    throw error
  })
  // The publisher hashes the canonical JSON payload, then writes one final line feed.
  const payload = bytes.at(-1) === 10 ? bytes.subarray(0, -1) : bytes
  if (digest(payload) !== revision)
    throw invalid("Search index revision differs from the manifest.")
  if (rankedIndex?.revision !== revision) {
    let index: SearchIndex
    try {
      index = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload))
    } catch {
      throw invalid("Invalid published search index JSON.")
    }
    if (index?.schemaVersion !== 1 || !Array.isArray(index.entries))
      throw invalid("Search index schema or entry count differs from the manifest.")
    rankedIndex = { revision, entries: index.entries.length, search: createSearch(index) }
  }
  if (rankedIndex.entries !== entries)
    throw invalid("Search index schema or entry count differs from the manifest.")
  const inventoryRevision = verifiedInventory(publication, expectedInventoryRevision)
  const receipt = {
    indexRevision: revision,
    buildRevision: manifest.buildRevision,
    ...(inventoryRevision !== undefined && { inventoryRevision }),
  }
  return { search: rankedIndex.search, receipt, path, manifest, readText: publication.readText }
}

const searchInventoryPin = {
  ...sha256,
  description:
    "Verify the published manifest and search index against this retained artifact inventory SHA-256.",
}
const diffInputs = { against: text, baselinePin: sha256, currentPin: sha256 }
const diffReceipt: JsonSchema = {
  type: "object",
  required: ["buildRevision", "inventoryRevision"],
  properties: { buildRevision: text, inventoryRevision: sha256 },
}
const diffRoute: JsonSchema = {
  type: "object",
  required: ["key", "before", "after"],
  properties: {
    key: text,
    before: { type: ["string", "null"] },
    after: { type: ["string", "null"] },
  },
}
const changeKind: JsonSchema = { enum: ["added", "modified", "removed"] }
const artifactChanges: JsonSchema = {
  type: "object",
  required: ["added", "modified", "removed"],
  properties: { added: paths, modified: paths, removed: paths },
}
const entityChange = { variant: text, change: changeKind, causes: paths }
const diffRows = {
  artifacts: {
    type: "object",
    required: ["path", "change"],
    properties: { path: text, change: changeKind },
  },
  pages: diffRoute,
  redirects: diffRoute,
  documents: {
    type: "object",
    required: ["entity", "variant", "context", "change", "sections", "causes"],
    properties: {
      entity: text,
      variant: text,
      context,
      title: { type: "string" },
      route: { type: "string" },
      change: changeKind,
      causes: paths,
      sections: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "change"],
          properties: { id: text, change: changeKind },
        },
      },
    },
  },
  dependants: {
    type: "object",
    required: ["document", "causes"],
    properties: { document: text, causes: paths },
  },
  entities: {
    type: "object",
    required: ["type", "variant", "change", "causes"],
    properties: { type: text, ...entityChange },
  },
  relations: {
    type: "object",
    required: ["id", "source", "target", "change", "causes"],
    properties: { id: text, source: text, target: text, change: changeKind, causes: paths },
  },
  evidence: {
    type: "object",
    required: ["kind", "id", "causes"],
    properties: { kind: { enum: ["entity", "relation"] }, id: text, causes: paths },
  },
  externalReferences: {
    type: "object",
    required: ["source", "target", "change"],
    properties: { source: text, target: externalReference, change: { enum: ["added", "removed"] } },
  },
} satisfies Record<PublicationDiffSection, JsonSchema>
const diffSection: JsonSchema = {
  enum: Object.keys(diffRows),
  description: "Select one kind of publication change.",
}
const publicationDiffOutput: JsonSchema = {
  type: "object",
  required: ["baseline", "current", "artifacts", "routes", "semantic"],
  properties: {
    baseline: diffReceipt,
    current: diffReceipt,
    artifacts: artifactChanges,
    routes: {
      type: "object",
      required: ["pages", "redirects"],
      properties: {
        pages: { type: "array", items: diffRows.pages },
        redirects: { type: "array", items: diffRows.redirects },
      },
    },
    semantic: {
      type: "object",
      required: ["documents", "dependants", "entities", "relations", "evidence", "navigation"],
      properties: {
        documents: { type: "array", items: diffRows.documents },
        dependants: { type: "array", items: diffRows.dependants },
        entities: {
          type: "object",
          additionalProperties: {
            type: "array",
            items: {
              type: "object",
              required: ["variant", "change", "causes"],
              properties: entityChange,
            },
          },
        },
        relations: { type: "array", items: diffRows.relations },
        evidence: { type: "array", items: diffRows.evidence },
        externalReferences: { type: "array", items: diffRows.externalReferences },
        navigation: { type: "boolean" },
      },
    },
  },
}

const impactInput: JsonSchema = {
  ...snapshotPinInput,
  dependentRequired: { baselinePin: ["against"] },
  properties: {
    ...snapshotPinInput.properties,
    mode: {
      enum: ["semantic", "files"],
      description: "Semantic mode (default) compares facts. Files mode uses file attribution.",
    },
    against: {
      ...text,
      description:
        "Compare with another build's published directory instead of the last local build. Semantic mode only.",
    },
    baselinePin: {
      ...sha256,
      description: "Require this artifact inventory revision for the explicit baseline directory.",
    },
  },
}
const impactAsset: JsonSchema = {
  type: "object",
  required: ["path", "change", "documents"],
  properties: {
    path: text,
    change: changeKind,
    documents: {
      type: "array",
      items: {
        type: "object",
        required: ["route", "sections"],
        properties: { route: text, sections: paths },
      },
    },
  },
}
const impactRows = {
  changes: {
    type: "object",
    required: ["path", "change", "attribution"],
    properties: { ...diffRows.artifacts.properties, attribution: text, dependants: offset },
  },
  documents: {
    ...diffRows.documents,
    required: ["entity", "variant", "context", "sections", "causes"],
    properties: {
      ...diffRows.documents.properties,
      sections: {
        type: "array",
        items: { oneOf: [text, diffRows.documents.properties.sections.items] },
      },
    },
  },
  entities: { ...diffRows.entities, required: ["type", "variant"] },
  relations: diffRows.relations,
  evidence: diffRows.evidence,
  dependants: diffRows.dependants,
  externalReferences: diffRows.externalReferences,
  assetDependants: impactAsset,
  sourceAssets: text,
  sourceReceipts: text,
  removedRoutes: text,
  unchecked: text,
} satisfies Record<ImpactSection, JsonSchema>
const impactSection: JsonSchema = {
  enum: impactSections,
  description: "Select one section of the impact report.",
}
const impactSummary = {
  current: sha256,
  baseline: baselineReceiptSchema,
  mode: { enum: ["semantic", "files"] },
  coverage: { enum: ["complete", "conservative"] },
  recommendation: { enum: ["none", "rebuild-affected", "rebuild-all"] },
} satisfies Record<string, JsonSchema>
const impactHeader = {
  ...impactSummary,
  environmentChanged: { type: "boolean" },
  shardsRead: offset,
  navigation: { type: "boolean" },
  contractsChanged: { type: "boolean" },
  contractPolicyChanged: { type: "boolean" },
  presentationChanged: { type: "boolean" },
  fallback: { type: "object" },
} satisfies Record<string, JsonSchema>

const templateInspectInput: JsonSchema = {
  ...snapshotPinInput,
  required: ["binding"],
  properties: { ...snapshotPinInput.properties, binding: text },
}
const templateConsumers: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["key", "identity", "route", "mode", "omitted", "sections"],
    properties: {
      key: text,
      identity: documentIdentity,
      route: text,
      mode: { enum: ["template", "replacement", "markdown"] },
      customOrder: { type: "boolean" },
      omitted: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "reason", "provenance", "restore"],
          properties: {
            id: text,
            reason: { enum: ["omit"] },
            provenance,
            restore: {
              type: "object",
              required: ["field", "value"],
              properties: { field: text, value: { enum: [false] } },
            },
          },
        },
      },
      sections: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "provenance"],
          properties: { id: text, title: { type: "string" }, provenance },
        },
      },
    },
  },
}
const planImpactRows: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["key", "identity", "route", "changed", "reason", "before", "after"],
    properties: {
      key: text,
      identity: documentIdentity,
      route: text,
      changed: { type: "boolean" },
      before: paths,
      after: paths,
      reason: {
        enum: [
          "document-added",
          "document-removed",
          "section-order",
          "document-changed",
          "whole-page-replacement",
          "entry-order-override",
          "same-output",
        ],
      },
    },
  },
}

const artifactDigest: JsonSchema = {
  type: "object",
  required: ["bytes", "sha256"],
  properties: { bytes: offset, sha256 },
}
const validatedTargets: JsonSchema = {
  type: "array",
  items: {
    type: "string",
    pattern: "^(web|markdown|manifest|semantic|search|delivery/[a-z][a-z0-9-]*)$",
  },
}

const templatePlanOutput: JsonSchema = {
  type: "object",
  required: ["status"],
  properties: {
    status: { enum: ["ready", "no_changes", "invalid", "incomplete"] },
    planId: sha256,
    write: {
      type: "object",
      required: ["file", "beforeRevision", "afterRevision"],
      properties: {
        file: text,
        beforeRevision: sha256,
        afterRevision: sha256,
      },
    },
    preconditions: {
      type: "object",
      required: ["readSetDigest", "toolchainRevision"],
      properties: {
        readSetDigest: sha256,
        toolchainRevision: sha256,
      },
    },
    validation: {
      type: "object",
      required: ["mode", "requiredTargets", "errors"],
      properties: {
        mode: { enum: ["full"] },
        requiredTargets: validatedTargets,
        errors: { enum: [0] },
      },
    },
    impact: {
      type: "object",
      required: [
        "coverage",
        "considered",
        "changed",
        "unchanged",
        "unchangedByReason",
        "preview",
        "omittedFromPreview",
      ],
      properties: {
        coverage: { enum: ["complete"] },
        considered: offset,
        changed: offset,
        unchanged: offset,
        unchangedByReason: { type: "object", additionalProperties: offset },
        preview: planImpactRows,
        omittedFromPreview: offset,
      },
    },
    diff: {
      type: "object",
      required: ["configuration"],
      properties: {
        artifacts: offset,
        configuration: {
          type: "object",
          required: ["before", "after"],
          properties: {
            before: { type: ["array", "null"], items: text },
            after: paths,
          },
        },
      },
    },
    diagnostics: {
      type: "array",
      items: {
        type: "object",
        required: ["code", "severity", "message"],
        properties: {
          code: text,
          severity: { enum: ["error"] },
          message: { type: "string" },
        },
      },
    },
  },
  oneOf: [
    {
      properties: { status: { enum: ["ready"] } },
      required: ["planId", "write", "preconditions", "validation", "impact", "diff"],
    },
    { properties: { status: { enum: ["no_changes"] } } },
    { properties: { status: { enum: ["invalid", "incomplete"] } }, required: ["diagnostics"] },
  ],
}

const searchResults: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: [
      "section",
      "document",
      "route",
      "title",
      "context",
      "sources",
      "snippet",
      "score",
      "rank",
      "citation",
    ],
    properties: {
      section: text,
      document: text,
      route: text,
      title: { type: "string" },
      heading: { type: "string" },
      subheading: { type: "string" },
      context,
      sources: paths,
      snippet: { type: "string" },
      score: { type: "number" },
      rank: { type: "integer", minimum: 1 },
      citation: {
        type: "object",
        required: ["revision", "document", "section", "route", "context", "sources"],
        properties: {
          revision: text,
          inventoryRevision: sha256,
          document: text,
          section: text,
          route: text,
          context,
          sources: paths,
        },
      },
    },
  },
}

const retrievalQuestions: JsonSchema = {
  type: "array",
  items: {
    type: "object",
    required: ["id", "rank", "hit", "top"],
    properties: {
      id: text,
      rank: { type: ["integer", "null"], minimum: 1 },
      hit: { type: "boolean" },
      cited: { type: "boolean" },
      top: paths,
    },
    oneOf: [
      { properties: { hit: { enum: [true] }, rank: { type: "integer" } } },
      { properties: { hit: { enum: [false] }, rank: { type: "null" }, cited: { enum: [false] } } },
    ],
  },
}

const datasetSchema: JsonSchema = {
  type: "object",
  required: ["schemaVersion", "questions"],
  additionalProperties: false,
  properties: {
    schemaVersion: { enum: [1] },
    k: { type: "integer", minimum: 1 },
    minimumRecall: { type: "number", minimum: 0, maximum: 1 },
    questions: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "question", "expect"],
        additionalProperties: false,
        properties: {
          id: text,
          question: text,
          context,
          expect: {
            type: "object",
            required: ["section"],
            additionalProperties: false,
            properties: {
              section: { type: ["string", "array"], items: text },
              source: text,
              answer: {
                type: "object",
                additionalProperties: false,
                required: ["contains"],
                properties: { contains: { type: "array", items: text }, citations: paths },
              },
            },
          },
        },
      },
    },
  },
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
const answersSchema: JsonSchema = {
  type: "object",
  required: ["producer", "version", "answers"],
  additionalProperties: false,
  properties: {
    producer: text,
    version: text,
    answers: {
      type: "object",
      additionalProperties: {
        type: "object",
        required: ["text", "citations"],
        additionalProperties: false,
        properties: { text, citations: paths },
      },
    },
  },
}

export async function buildSite(
  root: string,
  projections?: ProjectionCache,
  assemblies?: ReturnType<typeof createPageAssemblyCache>,
  builders: OutputBuilders = {},
  sourceHost: import("@docs-sdk-dev/node/internal/project").SourceHostOptions = {},
) {
  return buildProjectSnapshot(root, await capture(root, sourceHost.sourceAccess), {
    projections,
    assemblies,
    builders,
    sourceHost,
  })
}

/** Every Docs SDK operation the Node host offers. The CLI, SDK callers and MCP share this list. */
function registryInput(apply = false): JsonSchema {
  const common: Record<string, JsonSchema> = { mode: { enum: ["copy", "package"] } }
  if (apply) common.review = sha256
  const source: JsonSchema = {
    type: "object",
    additionalProperties: false,
    required: ["kind", "package", "export", "version"],
    properties: { kind: { enum: ["package"] }, package: text, export: text, version: text },
  }
  const inputs: Record<string, JsonSchema>[] = [
    { package: text, name: text },
    { registry: text, name: text },
    { source },
  ]
  return {
    type: "object",
    oneOf: inputs.map((fields) => {
      const properties = { ...common, ...fields }
      return {
        type: "object",
        additionalProperties: false,
        required: Object.keys(properties),
        properties,
      }
    }),
  }
}
const registryOutput: JsonSchema = {
  type: "object",
  required: ["file", "review", "pin", "status", "definition", "sections"],
  properties: {
    file: text,
    review: sha256,
    status: { enum: ["current", "new", "upgrade"] },
    sections: { type: "array", items: text },
    pin: { type: "object" },
    previous: { type: "object" },
    definition: { type: "object" },
  },
}

const scaffoldInput: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["identity", "format"],
  properties: {
    identity: documentIdentity,
    format: { enum: ["markdown", "mdx", "json", "overlay"] },
  },
}
const scaffoldOutput: JsonSchema = {
  type: "object",
  required: [
    "key",
    "file",
    "source",
    "snapshot",
    "review",
    "removedSections",
    "flattenedArtifacts",
    "losses",
  ],
  properties: {
    key: text,
    file: text,
    source: text,
    snapshot: sha256,
    review: sha256,
    losses: {
      type: "array",
      items: {
        type: "object",
        required: ["artifact", "source", "target", "severity", "kind", "message"],
        properties: {
          artifact: text,
          source: text,
          target: text,
          severity: text,
          kind: text,
          message: text,
          line: { type: "integer" },
        },
      },
    },
    removedSections: { type: "array", items: text },
    flattenedArtifacts: { type: "array", items: text },
  },
}

const workflowInput = (
  properties: Record<string, JsonSchema>,
  required: string[] = [],
): JsonSchema => ({ type: "object", additionalProperties: false, properties, required })
const workflowOutput = (
  required: string[],
  properties: Record<string, JsonSchema>,
): JsonSchema => ({ type: "object", required, properties })
const workflowItems: JsonSchema = { type: "array" }
const workflowState: JsonSchema = { type: "string" }
const workflowRead = {
  version: 1,
  reads: ["sources", "host-state"],
  projectCode: "required",
  effect: "read",
  changes: [],
  idempotent: true,
} as const
const workflowWrite = {
  ...workflowRead,
  effect: "write",
  changes: ["sources", "host-state"],
  idempotent: false,
} as const

export const operations: readonly Operation<any, any, Host>[] = [
  defineOperation({
    ...workflowRead,
    id: "docs.explain",
    summary: "Explain observed discovery, composition and provenance of public content.",
    input: workflowInput({ target: text, expectedSnapshot: sha256 }, ["target"]),
    output: workflowOutput(["status", "target", "snapshot"], {
      status: { enum: ["exact", "ambiguous", "not-found"] },
      target: text,
      snapshot: sha256,
      route: text,
      kind: text,
      source: text,
      defaults: workflowItems,
    }),
    async run(input: { target: string; expectedSnapshot?: string }, { root }: Host) {
      const { explainProject } = await import("./workflow.js")
      return explainProject(root, input)
    },
  }),
  defineOperation({
    ...workflowRead,
    id: "docs.project-types",
    summary: "Generate TypeScript declarations from the captured project without a publication.",
    input: none,
    output: workflowInput({ declarations: text }, ["declarations"]),
    async run(_input: object, { root }: Host) {
      const { generateProjectDeclarations } =
        await import("@docs-sdk-dev/node/internal/project-symbols")
      return { declarations: await generateProjectDeclarations(root) }
    },
  }),
  defineOperation({
    ...workflowRead,
    id: "extension.skills",
    summary:
      "List version-matched Skills from enabled packages, or read a selected Skill as reference data.",
    input: workflowInput({ extension: text, read: { type: "boolean" }, expectedSnapshot: sha256 }),
    output: workflowOutput(["status", "snapshot", "skills"], {
      status: { enum: ["exact", "not-found"] },
      snapshot: sha256,
      skills: {
        type: "array",
        items: workflowOutput(["extension", "package", "version", "path", "tasks", "trust"], {
          extension: text,
          package: text,
          version: text,
          path: text,
          tasks: { type: "array", items: text },
          trust: { enum: ["third-party-reference"] },
          markdown: workflowState,
          revision: sha256,
        }),
      },
    }),
    async run(input: import("./extension-skills.js").ExtensionSkillInput, { root }: Host) {
      const { extensionSkills } = await import("./extension-skills.js")
      return extensionSkills(root, input)
    },
  }),
  ...([false, true] as const).map((apply) =>
    defineOperation({
      ...(apply ? workflowWrite : workflowRead),
      idempotent: true,
      id: "content.refactor." + (apply ? "apply" : "preview"),
      summary: apply
        ? "Apply a reviewed semantic refactor to the same project revision."
        : "Preview a semantic refactor with exact file edits, route changes and unresolved references.",
      input: workflowInput(
        {
          kind: { enum: ["document", "resource", "context", "dimension"] },
          from: text,
          to: text,
          dimension: text,
          redirect: { type: "boolean" },
          expectedSnapshot: sha256,
          ...(apply && { review: sha256 }),
        },
        ["kind", "from", "to", ...(apply ? ["review"] : [])],
      ),
      output: apply
        ? workflowOutput(["status", "review", "files"], {
            status: workflowState,
            review: sha256,
            files: workflowItems,
          })
        : workflowOutput(["snapshot", "review", "files", "routes", "findings", "redirects"], {
            snapshot: sha256,
            review: sha256,
            files: workflowItems,
            routes: workflowItems,
            findings: workflowItems,
            redirects: workflowItems,
          }),
      async run(
        input: import("./refactor.js").RefactorInput & {
          review?: string
          expectedSnapshot?: string
        },
        { root }: Host,
      ) {
        const { previewRefactor, applyRefactor } = await import("./refactor.js")
        if (apply) return applyRefactor(root, { ...input, review: input.review! })
        if (input.expectedSnapshot) await captureExpected(root, input.expectedSnapshot)
        const preview = await previewRefactor(root, input)
        if (input.expectedSnapshot && input.expectedSnapshot !== preview.snapshot)
          throw new DocsError("DOCS_PLAN_STALE", "The project changed during refactor preview.")
        return preview
      },
    }),
  ),
  defineOperation({
    ...workflowWrite,
    idempotent: true,
    id: "content.refactor.revert",
    summary: "Restore the exact before-bytes of a previously applied refactor.",
    input: workflowInput({ review: sha256 }, ["review"]),
    output: workflowOutput(["status", "review"], { status: workflowState, review: sha256 }),
    async run({ review }: { review: string }, { root }: Host) {
      const { revertRefactor } = await import("./refactor.js")
      return revertRefactor(root, review)
    },
  }),
  ...([false, true] as const).flatMap((apply) => {
    const contract = apply ? workflowWrite : workflowRead
    const action = apply ? "apply" : "preview"
    return [
      defineOperation({
        ...contract,
        id: "content.new." + action,
        summary: apply
          ? "Create the reviewed document on the captured source revision."
          : "Preview the file, identity and route of a new authored document.",
        input: workflowInput(
          {
            path: text,
            title: text,
            format: { enum: ["markdown", "mdx", "json"] },
            ...(apply && { review: sha256 }),
          },
          apply ? ["path", "review"] : ["path"],
        ),
        output: workflowOutput(["status", "snapshot", "file", "source", "route", "review"], {
          status: { enum: ["preview", "applied"] },
          snapshot: sha256,
          file: text,
          source: text,
          route: text,
          review: sha256,
        }),
        async run(input: import("./workflow.js").NewDocument, { root }: Host) {
          const { newDocument } = await import("./workflow.js")
          return newDocument(root, input)
        },
      }),
      defineOperation({
        ...contract,
        id: "content.fix." + action,
        summary: apply
          ? "Apply exact reviewed link repairs to one authored file."
          : "Preview safe link repairs and report outstanding diagnostics.",
        input: workflowInput(
          { file: text, ...(apply && { review: sha256 }) },
          apply ? ["review"] : [],
        ),
        output: apply
          ? workflowOutput(["status", "snapshot", "file", "edits"], {
              status: workflowState,
              snapshot: sha256,
              file: text,
              edits: workflowItems,
            })
          : workflowOutput(["status", "snapshot", "repairs", "diagnostics"], {
              status: workflowState,
              snapshot: sha256,
              repairs: workflowItems,
              diagnostics: workflowItems,
            }),
        async run(input: import("./workflow.js").FixInput, { root }: Host) {
          const { fixProject } = await import("./workflow.js")
          return fixProject(root, input)
        },
      }),
    ]
  }),

  ...(
    [
      { id: "resources.plan", action: "plan" },
      { id: "resources.variants", action: "variants" },
      { id: "resources.coverage", action: "coverage" },
      { id: "resources.materialize", action: "materialize" },
      { id: "resources.validate", action: "validate-output" },
      { id: "docs.context.validate", action: "validate" },
      { id: "docs.context.available-values", action: "available-values" },
    ] as const
  ).map(({ id, action }) =>
    defineOperation({
      id,
      version: 1,
      reads: action === "coverage" ? ["sources", "output"] : ["sources"],
      projectCode: "required",
      effect: "read",
      changes: [],
      idempotent: true,
      summary:
        action === "validate"
          ? "Validate a choice against the project’s declared profiles and compatibility rules."
          : action === "validate-output"
            ? "Validate a staged resource against its pinned plan and target contracts without rerunning transformations."
            : action === "available-values"
              ? "List compatible values for one axis while preserving the other selections."
              : action === "plan"
                ? "Explain the derivation path from captured resource declarations without running transformations."
                : action === "coverage"
                  ? "Compare sparse requested contexts against declarations and optionally a pinned published semantic index."
                  : action === "variants"
                    ? "Read authored variants and explicitly requested publication targets."
                    : "Execute and validate one resource transformation against captured sources and return its output and provenance.",
      input: {
        type: "object",
        additionalProperties: false,
        required:
          action === "validate-output"
            ? ["provider", "id", "plan", "output"]
            : action === "validate"
              ? ["provider"]
              : ["provider", action === "available-values" ? "key" : "id"],
        properties: {
          provider: text,
          key: text,
          id: text,
          context,
          expectedSnapshot: sha256,
          ...((action === "materialize" || action === "validate-output") && {
            plan: {
              type: "object",
              required: ["provider", "requested", "generation", "schemaVersion", "steps", "path"],
              properties: {
                schemaVersion: { enum: [1] },
                provider: text,
                requested: {
                  type: "object",
                  required: ["id", "context"],
                  properties: { id: text, context },
                },
                generation: { type: "object" },
                steps: { type: "array" },
                path: { type: "object" },
              },
            },
          }),
          ...(action === "validate-output" && { output: { type: "object" } }),
          ...(action === "coverage" && {
            contexts: { type: "array", items: context },
            verify: { type: "boolean" },
            expectedInventoryRevision: sha256,
          }),
        },
      },
      output: {
        type: "object",
        required: ["status", "snapshotRevision"],
        properties: { status: text, snapshotRevision: sha256 },
      },
      async run(
        input: {
          provider: string
          id: string
          key: string
          context?: Context
          contexts?: Context[]
          plan?: DerivationPlan
          output?: MaterializedResource
          verify?: boolean
          expectedSnapshot?: string
          expectedInventoryRevision?: string
        },
        host: Host,
      ) {
        const { root } = host
        const snapshot = await captureExpected(root, input.expectedSnapshot)
        const definition = await loadProject(root, snapshot, undefined, false, {
          declarationsOnly: true,
        })
        const source = definition.configuredSources?.get(input.provider) as
          ResourcePublisher | undefined
        if (!source?.resources)
          throw new DocsError("DOCS_RESOURCE_UNKNOWN", "Unknown resource source.", {
            source: input.provider,
          })
        const { resources } = source
        const pin = { snapshotRevision: snapshot.revision }
        if (action === "validate" || action === "available-values") {
          const policy = resources.policy ?? { dimensions: {} }
          const requested = input.context ?? {}
          if (action === "available-values")
            return {
              ...pin,
              status: "available",
              values: availableContextValues(policy, input.key, requested),
            }
          const validation = validateContext(policy, requested)
          return { ...pin, status: validation.valid ? "valid" : "incompatible", ...validation }
        }
        if (action === "variants")
          return {
            ...pin,
            status: "available",
            sources: resources.sources.filter((item) => item.id === input.id),
            targets: resources.targets.filter((item) => item.id === input.id),
          }
        const runtime = createResourceRuntime({
          ...resources,
          revision: {
            ...(resources.revision ?? { implementation: "1" }),
            configuration: digest(
              canonicalJson([resources.revision?.configuration, snapshot.revision]),
            ),
          },
        })
        const read: ReadSource = async (source) => {
          const file = snapshot.files.get(source)
          if (!file)
            throw new DocsError(
              "DOCS_SOURCE_MISSING",
              "Resource input is absent from the project snapshot.",
              { source },
            )
          return file
        }
        const materialize = (request: ResourceVariant) => runtime.materialize(request, read)
        if (action === "coverage") {
          const contexts =
            input.contexts ??
            [...resources.sources, ...resources.targets]
              .filter((row) => row.id === input.id)
              .map((row) => row.context)
          const unique = new Map(contexts.map((context) => [variantId(input.id, context), context]))
          const publication = input.expectedInventoryRevision
            ? await publicationFor(host, undefined, input.expectedInventoryRevision)
            : undefined
          const entity = publication?.manifest.semantic
            ? await createSemanticLoader(publication.manifest.semantic, publication.readText, {
                digest,
              }).entity(input.id)
            : undefined
          const variants = []
          for (const [, requestedContext] of [...unique].sort(([a], [b]) => a.localeCompare(b))) {
            const plan = runtime.explain({ id: input.id, context: requestedContext })
            const published = entity?.variants.find(
              (item) => "context" in plan && item.variantId === variantId(input.id, plan.context),
            )
            const verification =
              input.verify && "source" in plan
                ? await withProjectCode(definition, async () => {
                    try {
                      const output = await materialize({ id: input.id, context: requestedContext })
                      return {
                        status: "materialized",
                        sha256: digest(output.text),
                        provenance: output.provenance,
                        steps: output.steps,
                      }
                    } catch (error) {
                      return {
                        status: "failed",
                        message: error instanceof Error ? error.message : String(error),
                        ...(error instanceof DocsError && {
                          code: error.code,
                          location: error.location,
                        }),
                      }
                    }
                  })
                : undefined
            variants.push({
              requestedContext,
              plan,
              ...(verification && { verification }),
              ...(publication && {
                publication: published
                  ? {
                      status: "materialized",
                      revision: published.revision,
                      provenance: published.provenance,
                    }
                  : { status: "absent" },
              }),
            })
          }
          return {
            ...pin,
            status: "available",
            variants,
            ...(publication && {
              inventoryRevision: input.expectedInventoryRevision,
              matchesWorkingSnapshot: publication.manifest.snapshot?.revision === snapshot.revision,
            }),
          }
        }
        const request: ResourceVariant = { id: input.id, context: input.context ?? {} }
        const explanation = runtime.explain(request)
        const plan = input.plan ?? (await runtime.plan(request, read))
        if (
          plan.provider !== input.provider ||
          plan.requested.id !== request.id ||
          (input.context && canonicalJson(plan.requested.context) !== canonicalJson(input.context))
        )
          throw new DocsError(
            "DOCS_DERIVATION_STALE",
            "The reviewed plan belongs to a different provider or target.",
          )
        if (action === "plan" || (!input.plan && !("source" in explanation)))
          return { ...pin, ...explanation, plan, provenance: plan.generation.inputs }
        if (action === "validate-output")
          return {
            ...pin,
            ...(await withProjectCode(definition, () =>
              runtime.validate(plan, input.output!, read),
            )),
          }
        const record = await withProjectCode(definition, () => runtime.execute(plan, read))
        return record.status === "materialized"
          ? { ...pin, ...record.output, status: record.status, plan }
          : { ...pin, ...record }
      },
    }),
  ),
  defineOperation({
    id: "content.scaffold.preview",
    version: 1,
    reads: ["sources"],
    projectCode: "required",
    effect: "read",
    changes: [],
    summary:
      "Compile and preview an authored Markdown page, native JSON document or pinned overlay for a generated edition.",
    idempotent: true,
    input: scaffoldInput,
    output: scaffoldOutput,
    run: (input: ScaffoldInput, { root }: Host) => previewScaffold(root, input),
  }),
  defineOperation({
    id: "content.scaffold.apply",
    version: 1,
    reads: ["sources"],
    projectCode: "required",
    effect: "write",
    changes: ["sources", "host-state"],
    summary: "Create a reviewed source file without overwriting an existing page.",
    idempotent: false,
    input: {
      ...scaffoldInput,
      required: [...scaffoldInput.required!, "review"],
      properties: { ...scaffoldInput.properties, review: sha256 },
    },
    output: scaffoldOutput,
    run: (input: ScaffoldInput & { review: string }, { root }: Host) => applyScaffold(root, input),
  }),
  ...(["preview", "apply"] as const).map((action) =>
    defineOperation({
      id: "registry.source." + action,
      version: 1,
      projectCode: "none",
      reads: ["sources"],
      effect: action === "preview" ? "read" : "write",
      changes: action === "preview" ? [] : ["sources", "host-state"],
      idempotent: true,
      summary:
        action === "preview"
          ? "Review source, dependencies and version of a local Site resource."
          : "Install the reviewed source without overwriting local edits.",
      input: {
        type: "object",
        additionalProperties: false,
        required: ["name", ...(action === "apply" ? ["review"] : [])],
        properties: {
          package: text,
          registry: text,
          name: text,
          ...(action === "apply" && { review: sha256 }),
        },
      },
      output: {
        type: "object",
        required: ["status", "file", "pin", "source", "dependencies", "review"],
        properties: {
          status: text,
          file: text,
          pin: { type: "object" },
          source: { type: "string" },
          dependencies: paths,
          review: sha256,
        },
      },
      run: async (input: SourceResource & { review: string }, { root }: Host) =>
        action === "preview"
          ? previewSourceResource(root, input)
          : applySourceResource(root, input),
    }),
  ),
  defineOperation({
    id: "registry.list",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "List templates, source resources and extension modules from an installed package or a checked-out registry.",
    input: {
      type: "object",
      additionalProperties: false,
      properties: { package: text, registry: text },
      oneOf: [{ required: ["package"] }, { required: ["registry"] }],
    },
    output: {
      type: "object",
      required: ["package", "version", "entries"],
      properties: { package: text, version: text, entries: { type: "array" } },
    },
    run: (input: RegistryLocation, { root }: Host) => listCatalog(root, input),
  }),
  ...(["preview", "apply"] as const).map((action) =>
    defineOperation({
      id: "registry." + action,
      version: 1,
      projectCode: "none",
      reads: ["sources"],
      effect: action === "preview" ? "read" : "write",
      changes: action === "preview" ? [] : ["sources", "host-state"],
      idempotent: true,
      summary:
        action === "preview"
          ? "Review a registry item before installation."
          : "Install the reviewed registry item under the project lock.",
      input: {
        type: "object",
        additionalProperties: false,
        required: ["name", ...(action === "apply" ? ["review"] : [])],
        properties: {
          package: text,
          registry: text,
          name: text,
          mode: { enum: ["copy", "package"] },
          ...(action === "apply" && { review: sha256 }),
        },
        oneOf: [{ required: ["package"] }, { required: ["registry"] }],
      },
      output: {
        type: "object",
        required: ["file", "review", "pin", "status"],
        properties: { file: text, review: sha256, pin: { type: "object" }, status: text },
      },
      run: (input: RegistryInstall & { review?: string }, { root }: Host) =>
        installRegistryItem(root, input, input.review),
    }),
  ),
  defineOperation({
    id: "template.registry.list",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    summary: "List data templates declared by an installed npm package.",
    idempotent: true,
    input: {
      type: "object",
      required: ["package"],
      additionalProperties: false,
      properties: { package: text },
    },
    output: {
      type: "object",
      required: ["package", "version", "templates"],
      properties: { package: text, version: text, templates: { type: "array", items: text } },
    },
    run: (input: { package: string }, { root }: Host) => listRegistry(root, input.package),
  }),
  defineOperation({
    id: "template.registry.preview",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    summary:
      "Preview a template from an installed npm package and read its definition, version and revision.",
    idempotent: true,
    input: registryInput(),
    output: registryOutput,
    run: (input: RegistryInput, { root }: Host) => previewRegistry(root, input),
  }),
  defineOperation({
    id: "template.registry.apply",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "write",
    changes: ["sources", "host-state"],
    summary: "Install or upgrade a reviewed template in package or editable copy mode.",
    idempotent: true,
    input: registryInput(true),
    output: registryOutput,
    run: (input: RegistryInput & { review: string }, { root }: Host) => applyRegistry(root, input),
  }),
  defineOperation({
    id: "sources.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Inspect adapter inputs, source revisions, discovery probes and shared placements for one captured project.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["snapshotRevision", "sources"],
      properties: { snapshotRevision: sha256, sources: { type: "array" } },
    },
    async run({ expectedSnapshot }: { expectedSnapshot?: string }, { root, signal }: Host) {
      const snapshot = await captureExpected(root, expectedSnapshot)
      const definition = await loadProject(root, snapshot, undefined, false, {
        inspectSources: true,
        signal,
      })
      await project(snapshot, definition).compile()
      return { snapshotRevision: snapshot.revision, sources: definition.sourceReceipts?.() ?? [] }
    },
  }),
  ...(["sync", "restore"] as const).map((action) =>
    defineOperation({
      id: "sources." + action,
      version: 1,
      reads: ["sources", "host-state", "upstream"],
      projectCode: "required",
      summary:
        action === "sync"
          ? "Resolve a registered Git or HTTP JSON source and save its revision lock."
          : "Restore a registered source cache from its tracked lock.",
      effect: "write",
      changes: action === "sync" ? ["sources", "host-state"] : ["host-state"],
      idempotent: action === "restore",
      input: {
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: { name: text },
      },
      output: {
        type: "object",
        required: ["source", "lock", "files", "ownership"],
        properties: {
          source: text,
          lock: text,
          commit: text,
          revision: text,
          files: offset,
          ownership: { enum: ["upstream"] },
        },
      },
      run: ({ name }: { name: string }, { root, signal }: Host) =>
        updateGitSource(root, name, action, signal),
    }),
  ),
  defineOperation({
    id: "block.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Locate authored blocks and nested paths in local Markdown or native JSON with exact UTF-16 source ranges. Pin subsequent pages to sourceRevision.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        offset: { type: "integer", minimum: 0 },
        limit: { type: "integer", minimum: 1, maximum: 100 },
        expectedSourceRevision: text,
      },
    },
    output: {
      type: "object",
      required: ["file", "sourceRevision", "total", "blocks"],
      properties: {
        file: text,
        sourceRevision: text,
        total: { type: "integer", minimum: 0 },
        nextOffset: { type: "integer", minimum: 1 },
        blocks: {
          type: "array",
          items: {
            type: "object",
            oneOf: blockSelector.oneOf,
            required: ["type", "path", "start", "end"],
            properties: {
              blockId: text,
              blockIndex: blockAddress.blockIndex,
              type: text,
              path: blockPath,
              start: { type: "integer", minimum: 0 },
              end: { type: "integer", minimum: 1 },
            },
          },
        },
      },
    },
    run: (input: Parameters<typeof inspectBlocks>[1], { root }: Host) => inspectBlocks(root, input),
  }),
  defineOperation({
    id: "block.read",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Read the exact authored Markdown block or native JSON value before editing. Repeat the selector with nextCursor to concatenate bounded UTF-8 chunks.",
    input: {
      type: "object",
      ...blockSelector,
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        ...blockAddress,
        path: blockPath,
        cursor: text,
        maxBytes: { type: "integer", minimum: 4, maximum: 65536 },
      },
    },
    output: {
      type: "object",
      required: ["file", "sourceRevision", "start", "end", "text"],
      properties: {
        file: text,
        sourceRevision: text,
        start: { type: "integer", minimum: 0 },
        end: { type: "integer", minimum: 0 },
        text: { type: "string" },
        nextCursor: text,
      },
    },
    run: (input: Parameters<typeof readBlock>[1], { root }: Host) => readBlock(root, input),
  }),
  defineOperation({
    id: "block.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Preview exact source bytes for a block by revision-pinned position in local Markdown or native JSON. JSON also accepts block IDs.",
    input: {
      type: "object",
      ...blockSelector,
      required: ["file", "replacement"],
      additionalProperties: false,
      properties: { file: text, ...blockAddress, path: blockPath, replacement: text },
    },
    output: {
      type: "object",
      required: [
        "file",
        "before",
        "replacement",
        "snapshot",
        "sourceRevision",
        "candidateRevision",
      ],
      oneOf: blockSelector.oneOf,
      properties: {
        ...reviewedSource,
        blockId: text,
        blockIndex: { type: "integer", minimum: 0 },
        path: blockPath,
        before: { type: "string" },
        replacement: text,
      },
    },
    run: (input: Parameters<typeof previewBlock>[1], { root }: Host) => previewBlock(root, input),
  }),
  defineOperation({
    id: "block.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Apply a reviewed Markdown or native JSON block replacement under the project source lock.",
    input: {
      type: "object",
      ...blockSelector,
      required: ["file", "replacement", "expectedSnapshot", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        ...blockAddress,
        path: blockPath,
        replacement: text,
        expectedSnapshot: text,
        candidateRevision: text,
      },
    },
    output: sourceWriteResult,
    run: (input: Parameters<typeof applyBlock>[1], { root }: Host) => applyBlock(root, input),
  }),
  defineOperation({
    id: "content.replace",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Replace a locally owned native JSON document with reviewed UTF-8 text. Supply SHA-256 digests of the original and candidate bytes.",
    input: {
      type: "object",
      required: ["file", "candidate", "expectedSourceRevision", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        candidate: text,
        expectedSourceRevision: text,
        candidateRevision: text,
      },
    },
    output: sourceWriteResult,
    run: (input: Parameters<typeof replaceContentJson>[1], { root }: Host) =>
      replaceContentJson(root, input),
  }),
  defineOperation({
    id: "content.upgrade.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Review the built-in native JSON v2 upgrade, including its source and candidate digests. Pass includeCandidate false to omit the complete candidate text.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        includeCandidate: { type: "boolean" },
      },
    },
    output: {
      type: "object",
      required: [
        "file",
        "sourceVersion",
        "candidateVersion",
        "sourceRevision",
        "candidateRevision",
        "blocks",
      ],
      properties: {
        file: text,
        sourceVersion: { enum: [1, 2] },
        candidateVersion: { enum: [2] },
        sourceRevision: sha256,
        candidateRevision: sha256,
        blocks: offset,
        candidate: text,
      },
    },
    run: (input: Parameters<typeof previewContentUpgrade>[1], { root }: Host) =>
      previewContentUpgrade(root, input),
  }),
  defineOperation({
    id: "content.upgrade.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary: "Recompute and apply the reviewed native JSON v2 upgrade under the source lock.",
    input: {
      type: "object",
      required: ["file", "expectedSourceRevision", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        expectedSourceRevision: sha256,
        candidateRevision: sha256,
      },
    },
    output: sourceWriteResult,
    run: (input: Parameters<typeof applyContentUpgrade>[1], { root }: Host) =>
      applyContentUpgrade(root, input),
  }),
  defineOperation({
    id: "fragment.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Preview replacement Markdown for a single-source local fragment and compare compiled project pages.",
    input: {
      type: "object",
      required: ["id", "file", "markdown"],
      additionalProperties: false,
      properties: { id: text, context, file: text, markdown: { type: "string" } },
    },
    output: {
      type: "object",
      required: [
        "variant",
        "file",
        "snapshot",
        "sourceRevision",
        "candidateRevision",
        "changedRoutes",
      ],
      properties: { ...reviewedSource, variant: text, changedRoutes: paths },
    },
    run: (input: Parameters<typeof previewFragment>[1], { root }: Host) =>
      previewFragment(root, input),
  }),
  defineOperation({
    id: "fragment.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary: "Commit reviewed shared Markdown against its project snapshot and candidate digest.",
    input: {
      type: "object",
      required: ["id", "file", "markdown", "expectedSnapshot", "candidateRevision"],
      additionalProperties: false,
      properties: {
        id: text,
        context,
        file: text,
        markdown: { type: "string" },
        expectedSnapshot: text,
        candidateRevision: text,
      },
    },
    output: sourceWriteResult,
    run: (input: Parameters<typeof applyFragment>[1], { root }: Host) => applyFragment(root, input),
  }),
  defineOperation({
    id: "navigation.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary: "Review the discovered page order for a local folder navigation edit.",
    input: {
      type: "object",
      required: ["file", "pages"],
      additionalProperties: false,
      properties: { file: text, pages: { type: "array", items: text } },
    },
    output: {
      type: "object",
      required: ["file", "before", "after", "snapshot", "sourceRevision", "candidateRevision"],
      properties: { ...reviewedSource, before: paths, after: paths },
    },
    run: (input: Parameters<typeof previewNavigation>[1], { root }: Host) =>
      previewNavigation(root, input),
  }),
  defineOperation({
    id: "navigation.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Apply reviewed navigation bytes under the source lock, checking the project revision.",
    input: {
      type: "object",
      required: ["file", "pages", "expectedSnapshot", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        pages: { type: "array", items: text },
        expectedSnapshot: text,
        candidateRevision: text,
      },
    },
    output: sourceWriteResult,
    run: (input: Parameters<typeof applyNavigation>[1], { root }: Host) =>
      applyNavigation(root, input),
  }),
  defineOperation({
    id: "content.mdx.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "List a page of editable MDX elements and their source positions without rendering the page. Continue with nextOffset and expectedRevision.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: {
        file: text,
        offset,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        expectedRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["file", "revision", "ownership", "total", "elements"],
      properties: {
        file: text,
        revision: sha256,
        ownership: { enum: ["local", "upstream"] },
        total: offset,
        elements: mdxElements,
        nextOffset: { type: "integer", minimum: 1 },
      },
    },
    run: (input: Parameters<typeof inspectMdx>[1], { root }: Host) => inspectMdx(root, input),
  }),
  defineOperation({
    id: "content.mdx.preview",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Inspect supported MDX properties or preview a revision-pinned literal edit in Markdown and HTML.",
    input: {
      type: "object",
      required: ["file"],
      additionalProperties: false,
      properties: { file: text, expectedRevision: text, edit: mdxAttributeEdit },
    },
    output: {
      type: "object",
      required: ["file", "revision", "candidateRevision", "ownership", "elements", "preview"],
      properties: {
        file: text,
        revision: text,
        candidateRevision: text,
        ownership: { enum: ["local", "upstream"] },
        candidate: { type: "string" },
        elements: mdxElements,
        preview: {
          type: "object",
          required: ["title", "html", "markdown"],
          properties: {
            title: { type: "string" },
            html: { type: "string" },
            markdown: { type: "string" },
          },
        },
      },
    },
    run: (input: Parameters<typeof previewMdx>[1], { root }: Host) => previewMdx(root, input),
  }),
  defineOperation({
    id: "content.mdx.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    summary:
      "Apply a reviewed literal attribute edit to a locally owned MDX page under the source lock.",
    input: {
      type: "object",
      required: ["file", "edit", "expectedRevision", "candidateRevision"],
      additionalProperties: false,
      properties: {
        file: text,
        edit: mdxAttributeEdit,
        expectedRevision: sha256,
        candidateRevision: sha256,
      },
    },
    output: sourceWriteResult,
    run: (input: Parameters<typeof applyMdx>[1], { root }: Host) => applyMdx(root, input),
  }),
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
      return buildProjectSnapshot(root, snapshot, { sourceHost: { signal }, ssr, phasesMs })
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
      const { writeWebPublication } = await import("@docs-sdk-dev/node/internal/web-publication")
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
        const result = await buildProjectSnapshot(root, snapshot, { stateRoot: state, phasesMs })
        const run = basename(state)
        return { ...result, run, directory: ".docs-sdk/" + run + "/dist/site" }
      } catch (error) {
        await rm(state, { recursive: true, force: true })
        throw error
      }
    },
  }),
  defineOperation({
    id: "docs.diff",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Compare two verified publications by artifact bytes, routes, redirects, semantic facts, evidence and transitive consumers.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["against"],
      additionalProperties: false,
      properties: diffInputs,
    },
    output: publicationDiffOutput,
    run: (input: Parameters<typeof diffPublications>[1], { root }: Host) =>
      diffPublications(root, input),
  }),
  defineOperation({
    id: "docs.diff.page",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read one page of publication changes. A continuation pins both verified inventories and the selected section.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["against", "section"],
      additionalProperties: false,
      properties: {
        ...diffInputs,
        section: diffSection,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Rows per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["baseline", "current", "section", "total", "items"],
      properties: {
        baseline: diffReceipt,
        current: diffReceipt,
        section: diffSection,
        total: offset,
        items: { type: "array" },
        navigation: { type: "boolean" },
        nextCursor: text,
      },
      oneOf: Object.entries(diffRows).map(([section, items]) => ({
        properties: { section: { enum: [section] }, items: { type: "array", items } },
      })),
    },
    run: (input: Parameters<typeof diffPublicationPage>[1], { root }: Host) =>
      diffPublicationPage(root, input),
  }),
  defineOperation({
    id: "docs.history",
    version: 1,
    reads: ["output", "host-state"],
    projectCode: "none",
    summary:
      "List locally recorded static publications, the active revision and any recorded lock owner. For a bounded page, supply limit and continue with nextOffset and expectedHistoryRevision.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        offset,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        expectedHistoryRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["active", "revisions"],
      properties: {
        active: { type: ["string", "null"] },
        revisions: { type: "array", items: text },
        historyRevision: sha256,
        total: offset,
        nextOffset: { type: "integer", minimum: 1 },
        writer: {
          type: ["object", "null"],
          required: ["host", "pid"],
          properties: { host: text, pid: { type: "integer", minimum: 1 } },
          description:
            "Recorded lock owner. Null means the owner is unknown. Omitted when no lock was observed.",
        },
      },
    },
    run: (input: NonNullable<Parameters<typeof publicationHistory>[1]>, { root }: Host) =>
      publicationHistory(root, input),
  }),
  defineOperation({
    id: "docs.rollback",
    version: 1,
    reads: ["output", "host-state"],
    projectCode: "none",
    summary: "Verify and activate a stored static publication with an expected-current revision.",
    effect: "write",
    changes: ["output", "host-state"],
    idempotent: true,
    input: {
      type: "object",
      required: ["revision", "expectedCurrent"],
      additionalProperties: false,
      properties: {
        revision: { type: "string", pattern: "^[0-9a-f]{64}$" },
        expectedCurrent: { type: "string", pattern: "^[0-9a-f]{64}$" },
      },
    },
    output: {
      type: "object",
      required: ["buildRevision", "inventoryRevision", "alreadyCurrent"],
      properties: {
        buildRevision: sha256,
        inventoryRevision: sha256,
        alreadyCurrent: { type: "boolean" },
      },
    },
    run: (input: Parameters<typeof rollbackPublication>[1], { root }: Host) =>
      rollbackPublication(root, input),
  }),
  defineOperation({
    id: "docs.verify",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Verify every published artifact byte, optionally pin the inventory digest or compare a verified build directory.",
    input: {
      type: "object",
      additionalProperties: false,
      properties: { expectedRevision: sha256, against: text },
    },
    output: {
      type: "object",
      required: ["buildRevision", "inventoryRevision", "files"],
      properties: {
        ...diffReceipt.properties,
        files: offset,
        against: sha256,
        changes: artifactChanges,
      },
    },
    run: (input: Parameters<typeof verifySite>[1], { root }: Host) => verifySite(root, input),
  }),
  defineOperation({
    id: "docs.audit",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    effect: "read",
    changes: [],
    summary:
      "Audit captured documentation and optionally inspect rendered HTML from a verified Site publication.",
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        site: { type: "boolean" },
        expectedSnapshot: sha256,
        expectedInventoryRevision: sha256,
      },
    },
    output: {
      type: "object",
      required: ["status", "snapshotRevision", "diagnostics"],
      properties: {
        status: text,
        snapshotRevision: sha256,
        diagnostics: { type: "array" },
        site: { type: "object" },
      },
    },
    async run(
      input: { site?: boolean; expectedSnapshot?: string; expectedInventoryRevision?: string },
      { root }: Host,
    ) {
      const source = await diagnose(root, input.expectedSnapshot)
      if (!input.site && !input.expectedInventoryRevision) return source
      const receipt = await verifySite(root, { expectedRevision: input.expectedInventoryRevision })
      const publication = await published(root, receipt.buildRevision, receipt.inventoryRevision)
      const report = await (
        await import("./site-audit.js")
      ).auditSite(
        publication.manifest,
        publication.readText,
        (path) => {
          if (!("artifact" in publication)) return false
          try {
            publication.artifact(path)
            return true
          } catch {
            return false
          }
        },
        publication.readBytes,
      )
      return {
        ...source,
        diagnostics: [...source.diagnostics, ...report.findings],
        site: {
          status: report.status,
          checked: report.checked,
          buildRevision: receipt.buildRevision,
          inventoryRevision: receipt.inventoryRevision,
          snapshotRevision: publication.manifest.snapshot?.revision,
          matchesWorkingSnapshot:
            publication.manifest.snapshot?.revision === source.snapshotRevision,
        },
      }
    },
  }),
  defineOperation({
    id: "docs.doctor",
    version: 1,
    projectCode: "none",
    reads: ["sources", "output"],
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Report project configuration, installed CLI capabilities and publication availability without loading project code.",
    input: none,
    output: {
      type: "object",
      required: ["node", "configuration", "capabilities", "published"],
      properties: {
        node: text,
        configuration: text,
        capabilities: { type: "object" },
        published: { type: "boolean" },
      },
    },
    async run(_input: unknown, { root }: Host) {
      const exists = (path: string) =>
        realpath(path).then(
          () => true,
          (error) => {
            if (error.code === "ENOENT") return false
            throw error
          },
        )
      const available = async (name: string) => {
        try {
          return await exists(fileURLToPath(import.meta.resolve(name)))
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ERR_MODULE_NOT_FOUND") return false
          throw error
        }
      }
      const [site, linker, configured, published] = await Promise.all([
        available("@docs-sdk-dev/site"),
        available("@docs-sdk-dev/linker"),
        exists(resolve(root, "docs.config.ts")),
        exists(resolve(root, "dist/site/manifest.json")),
      ])
      return {
        node: process.versions.node,
        configuration: configured ? "docs.config.ts" : "automatic",
        capabilities: { site, linker },
        published,
      }
    },
  }),
  defineOperation({
    id: "docs.diagnostics",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Locate documentation problems and their evidence, waivers and available repair previews.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["snapshotRevision", "status", "diagnostics"],
      properties: {
        snapshotRevision: sha256,
        status: { enum: ["pass", "fail"] },
        diagnostics: {
          type: "array",
          items: {
            type: "object",
            required: ["domain", "code", "severity", "message", "detail"],
            properties: {
              domain: text,
              code: text,
              severity: { enum: ["error", "warning", "info"] },
              message: text,
              detail: { type: "object" },
              location: { type: "object" },
              related: provenance,
              waived: text,
              fixes: { type: "array" },
            },
          },
        },
      },
    },
    run: ({ expectedSnapshot }: { expectedSnapshot?: string }, { root }: Host) =>
      diagnose(root, expectedSnapshot),
  }),
  defineOperation({
    id: "docs.validate",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary: "Compile the project without writing output.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: snapshotPinInput,
    output: {
      type: "object",
      required: ["valid", "documents", "snapshotRevision"],
      properties: {
        valid: { enum: [true] },
        documents: offset,
        snapshotRevision: sha256,
      },
    },
    async run({ expectedSnapshot }: { expectedSnapshot?: string }, { root }: Host) {
      const snapshot = await captureExpected(root, expectedSnapshot)
      const definition = await loadProject(root, snapshot)
      const documents = await project(snapshot, definition).compile()
      const publicFiles = assetFiles(snapshot, definition.sourceAssets)
      checkSite(documents, definition.redirects, publicFiles, definition)
      siteSettings(definition.site, publicFiles, snapshot.files.has("site/style.css"))
      const { index } = validateSemantics(documents, { ...definition, snapshot })
      const { compileProjectNavigation } =
        await import("@docs-sdk-dev/node/internal/access-publication")
      compileProjectNavigation(definition, documents, index, snapshot)
      return {
        valid: true,
        snapshotRevision: snapshot.revision,
        documents: documents.length,
        ...(definition.publishedSources && { sources: definition.publishedSources }),
      }
    },
  }),
  defineOperation({
    id: "template.inspect",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Describe a template binding: sections, effective order, editable schema and consumers.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: templateInspectInput,
    output: {
      type: "object",
      required: ["schemaVersion", "binding", "snapshot", "template", "consumers"],
      properties: {
        schemaVersion: { enum: [1] },
        binding: text,
        snapshot: sha256,
        template: {
          type: "object",
          properties: {
            targets: validatedTargets,
            contract: {
              type: "object",
              properties: {
                entityType: text,
                requiredProjections: { type: "array", items: { enum: ["web", "markdown"] } },
              },
            },
          },
        },
        consumers: templateConsumers,
      },
    },
    run: (
      { binding, expectedSnapshot }: { binding: string; expectedSnapshot?: string },
      { root }: Host,
    ) => inspect(root, binding, expectedSnapshot),
  }),
  defineOperation({
    id: "template.inspect.page",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Read bounded consumer rows for a template binding. Continue with the binding, returned snapshot as expectedSnapshot, and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...templateInspectInput,
      dependentRequired: { cursor: ["expectedSnapshot"] },
      properties: {
        ...templateInspectInput.properties,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Consumers per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["binding", "snapshot", "templateId", "reportRevision", "total", "consumers"],
      properties: {
        binding: text,
        snapshot: sha256,
        templateId: text,
        reportRevision: sha256,
        total: offset,
        consumers: templateConsumers,
        nextCursor: text,
      },
    },
    run: (input: Parameters<typeof inspectPage>[1], { root }: Host) => inspectPage(root, input),
  }),
  defineOperation({
    id: "template.plan",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Validate a section.move against every output and save the exact candidate. Requires the snapshot from inspect.",
    effect: "write",
    changes: ["host-state"],
    idempotent: false,
    input: {
      type: "object",
      required: ["schemaVersion", "binding", "expectedSnapshot", "operation"],
      additionalProperties: false,
      properties: {
        schemaVersion: { enum: [1] },
        binding: text,
        expectedSnapshot: text,
        artifactDiff: {
          type: "boolean",
          description:
            "Compare both complete deliveries and retain changed artifact hashes for paged review.",
        },
        operation: {
          type: "object",
          required: ["type", "section", "before"],
          additionalProperties: false,
          properties: { type: { enum: ["section.move"] }, section: text, before: text },
        },
      },
    },
    output: templatePlanOutput,
    run: (input: Parameters<typeof plan>[1], { root }: Host) => plan(root, input),
  }),
  defineOperation({
    id: "template.preview",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    summary:
      "Read a page of the saved document impact for a reviewed plan, including shared bindings.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: planPageInput,
    output: {
      type: "object",
      required: ["planId", "total", "offset", "rows", "nextOffset"],
      properties: {
        planId: sha256,
        total: offset,
        offset,
        nextOffset: { type: ["integer", "null"], minimum: 0 },
        rows: planImpactRows,
      },
    },
    run: (
      { planId, offset, limit }: { planId: string; offset?: number; limit?: number },
      { root }: Host,
    ) => preview(root, planId, offset, limit),
  }),
  defineOperation({
    id: "template.artifacts",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Read a page of added, modified and removed delivery artifacts captured with template.plan artifactDiff.",
    input: planPageInput,
    output: {
      type: "object",
      required: ["planId", "total", "offset", "rows", "nextOffset"],
      properties: {
        planId: sha256,
        total: offset,
        offset,
        nextOffset: { type: ["integer", "null"], minimum: 0 },
        rows: {
          type: "array",
          items: {
            type: "object",
            required: ["path", "change"],
            properties: {
              path: text,
              change: { enum: ["added", "modified", "removed"] },
              before: artifactDigest,
              after: artifactDigest,
            },
          },
        },
      },
    },
    run: (
      { planId, offset, limit }: { planId: string; offset?: number; limit?: number },
      { root }: Host,
    ) => planArtifacts(root, planId, offset, limit),
  }),
  defineOperation({
    id: "template.inputs",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Page through the captured project paths and revisions a saved plan checks at apply. Includes the combined declared environment digest when present.",
    input: planPageInput,
    output: {
      type: "object",
      required: ["planId", "snapshot", "total", "offset", "rows", "nextOffset"],
      properties: {
        planId: text,
        snapshot: text,
        environmentRevision: text,
        total: offset,
        offset,
        nextOffset: { type: ["integer", "null"], minimum: 0 },
        rows: {
          type: "array",
          items: {
            type: "object",
            required: ["path", "revision"],
            properties: { path: text, revision: text },
          },
        },
      },
    },
    run: (
      { planId, offset, limit }: { planId: string; offset?: number; limit?: number },
      { root }: Host,
    ) => planInputs(root, planId, offset, limit),
  }),
  defineOperation({
    id: "template.read",
    version: 1,
    reads: ["host-state"],
    projectCode: "none",
    summary:
      "Read saved before or after configuration bytes or a changed document's Markdown. Continue with the same selector and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["planId", "target", "side"],
      additionalProperties: false,
      properties: {
        planId: sha256,
        side: { enum: ["before", "after"] },
        target: { enum: ["configuration", "markdown"] },
        key: {
          ...text,
          description: "Document key returned by template.preview. Required for Markdown.",
        },
        cursor: text,
        maxBytes: {
          ...chunkByteLimit,
          description: "Maximum UTF-8 bytes of text per response. Default 8192.",
        },
      },
      oneOf: [
        { properties: { target: { enum: ["configuration"] } } },
        { properties: { target: { enum: ["markdown"] } }, required: ["key"] },
      ],
    },
    output: {
      type: "object",
      required: ["planId", "target", "side", "revision", "bytes", "text"],
      properties: {
        planId: sha256,
        target: { enum: ["configuration", "markdown"] },
        side: { enum: ["before", "after"] },
        revision: sha256,
        bytes: offset,
        text: { type: "string" },
        file: text,
        key: text,
        nextCursor: text,
      },
    },
    run: (input: Parameters<typeof readPlanContent>[1], { root }: Host) =>
      readPlanContent(root, input),
  }),
  defineOperation({
    id: "template.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary: "Write a ready plan's candidate bytes if its inputs are unchanged. Does not rebuild.",
    effect: "write",
    changes: ["sources"],
    idempotent: true,
    input: {
      type: "object",
      required: ["planId"],
      additionalProperties: false,
      properties: { planId: { type: "string", pattern: "^[a-f0-9]{64}$" } },
    },
    output: {
      ...sourceWriteResult,
      required: ["status", "sourceApplied", "artifactsPublished"],
      properties: { ...sourceWriteResult.properties, artifactsPublished: { enum: [false] } },
    },
    run: ({ planId }: { planId: string }, { root }: Host) => apply(root, planId),
  }),
  defineOperation({
    id: "docs.read",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read published Markdown by document, section or heading. Pass context to select a reading projection. Null when unavailable.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["identity"],
      additionalProperties: false,
      properties: {
        identity: {
          ...documentIdentity,
          description:
            documentIdentity.description +
            ' To read the whole guide, pass docs.read the input {"identity":{"scope":"guide","id":"overview"}}.',
        },
        context: {
          ...context,
          description: "Explicit reading context, including preference Dimensions.",
        },
        expectedBuildRevision: buildRevisionPin,
        expectedInventoryRevision: markdownInventoryPin,
        section: {
          ...text,
          description:
            "Section ID, the part after # in section:<scope>/<id>#<section>, such as props.",
        },
        heading: {
          ...text,
          description:
            "A heading anchor inside the section, such as the part after # in a search result's route when it names a subheading. Requires section.",
        },
      },
    },
    output: {
      type: ["object", "null"],
      required: ["markdown", "buildRevision"],
      properties: {
        markdown: { type: "string" },
        buildRevision: text,
        inventoryRevision: sha256,
      },
    },
    async run(
      {
        identity,
        context,
        section,
        heading,
        expectedBuildRevision,
        expectedInventoryRevision,
      }: {
        identity: Identity
        context?: Context
        section?: string
        heading?: string
        expectedBuildRevision?: string
        expectedInventoryRevision?: string
      },
      host: Host,
    ) {
      if (heading !== undefined && section === undefined)
        throw new DocsError(
          "DOCS_OPERATION_INPUT",
          "A heading is read within a section; pass section too.",
          { field: "input.heading" },
        )
      const publication = await publicationFor(
        host,
        expectedBuildRevision,
        expectedInventoryRevision,
      )
      const reader =
        "reader" in publication
          ? publication.reader
          : createReader(publication.manifest, publication.readText)
      const requested = context ?? (reader.lookup(identity)?.availability ? {} : undefined)
      const result = await reader.read(identity, section, heading, requested)
      const inventoryRevision = verifiedInventory(publication, expectedInventoryRevision)
      return (
        result && {
          ...result,
          buildRevision: publication.manifest.buildRevision,
          ...(inventoryRevision !== undefined && { inventoryRevision }),
        }
      )
    },
  }),
  defineOperation({
    id: "docs.projection.catalog",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read the declared delivery contracts of a pinned publication. Older publications return a null catalog.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["expectedInventoryRevision"],
      properties: { expectedInventoryRevision: markdownInventoryPin },
    },
    output: {
      type: "object",
      required: ["buildRevision", "inventoryRevision", "catalog"],
      properties: {
        buildRevision: text,
        inventoryRevision: sha256,
        catalog: {
          type: ["object", "null"],
          required: ["schemaVersion", "targets"],
          properties: {
            schemaVersion: { enum: [1] },
            targets: {
              type: "array",
              items: {
                type: "object",
                required: [
                  "target",
                  "entityTypes",
                  "relations",
                  "context",
                  "requiredManifestFields",
                  "sourceEvidence",
                ],
                properties: {
                  target: { enum: ["web", "markdown", "semantic", "search"] },
                  entityTypes: {
                    oneOf: [
                      { enum: ["indexed"] },
                      { type: "array", items: { enum: ["document", "section"] } },
                    ],
                  },
                  relations: { enum: ["content-links", "indexed", "omitted"] },
                  context: { enum: ["document-edition", "entity-variant", "section-edition"] },
                  requiredManifestFields: {
                    type: "array",
                    items: { enum: ["documents", "semantic", "search"] },
                  },
                  sourceEvidence: {
                    enum: ["manifest-provenance", "semantic-provenance", "source-paths"],
                  },
                  recordsDocumentLosses: { enum: [true] },
                  codeBlocks: { enum: ["include", "exclude"] },
                },
              },
            },
          },
        },
      },
    },
    async run(
      { expectedInventoryRevision }: { expectedInventoryRevision: string },
      { root }: Host,
    ) {
      const publication = await published(root, undefined, expectedInventoryRevision)
      return "projectionCatalog" in publication
        ? publication.projectionCatalog()
        : {
            buildRevision: publication.manifest.buildRevision,
            inventoryRevision: expectedInventoryRevision,
            catalog: null,
          }
    },
  }),
  defineOperation({
    id: "docs.projections",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Describe the emitted HTML and Markdown for an exact edition in a pinned publication, including recorded projection losses.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["identity", "expectedInventoryRevision"],
      properties: { identity: documentIdentity, expectedInventoryRevision: markdownInventoryPin },
    },
    output: {
      type: "object",
      required: ["status", "buildRevision", "inventoryRevision"],
      properties: {
        status: { enum: ["found", "not-found"] },
        identity: documentIdentity,
        buildRevision: text,
        inventoryRevision: sha256,
        provenance,
        targets: {
          type: "array",
          items: {
            type: "object",
            required: ["target", "path", "bytes", "sha256", "losses"],
            properties: {
              target: { enum: ["web", "markdown"] },
              path: text,
              href: text,
              bytes: offset,
              sha256,
              losses: {
                type: "array",
                items: {
                  type: "object",
                  required: ["target", "kind", "severity", "source", "message", "section"],
                  properties: {
                    target: { enum: ["web", "markdown"] },
                    kind: text,
                    severity: { enum: ["warning", "info"] },
                    source: { type: "string" },
                    line: sourceLine,
                    message: text,
                    section: text,
                  },
                },
              },
            },
          },
        },
      },
      oneOf: [
        {
          properties: { status: { enum: ["found"] } },
          required: ["identity", "provenance", "targets"],
        },
        { properties: { status: { enum: ["not-found"] } } },
      ],
    },
    async run(
      {
        identity,
        expectedInventoryRevision,
      }: { identity: Identity; expectedInventoryRevision: string },
      { root }: Host,
    ) {
      const publication = await published(root, undefined, expectedInventoryRevision)
      const result =
        "documentProjections" in publication ? publication.documentProjections(identity) : null
      return result
        ? { status: "found", ...result }
        : {
            status: "not-found",
            buildRevision: publication.manifest.buildRevision,
            inventoryRevision: expectedInventoryRevision,
          }
    },
  }),
  defineOperation({
    id: "docs.read.chunk",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Read a bounded UTF-8 Markdown chunk of an exact document edition or section. Concatenate chunks in order. Repeat the selector with nextCursor until it is absent.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["identity"],
      additionalProperties: false,
      properties: {
        identity: documentIdentity,
        context,
        section: text,
        cursor: text,
        expectedBuildRevision: buildRevisionPin,
        expectedInventoryRevision: markdownInventoryPin,
        maxBytes: {
          ...chunkByteLimit,
          description: "Maximum UTF-8 bytes of Markdown per response. Default 8192.",
        },
      },
    },
    output: {
      type: "object",
      required: ["revision", "status"],
      properties: {
        revision: text,
        inventoryRevision: sha256,
        status: { enum: ["found", "not-found"] },
        markdown: { type: "string" },
        nextCursor: text,
      },
    },
    async run(
      {
        identity,
        context,
        section,
        cursor,
        maxBytes = 8192,
        expectedBuildRevision,
        expectedInventoryRevision,
      }: {
        identity: Identity
        context?: Context
        section?: string
        cursor?: string
        maxBytes?: number
        expectedBuildRevision?: string
        expectedInventoryRevision?: string
      },
      { root }: Host,
    ) {
      const publication = await published(root, expectedBuildRevision, expectedInventoryRevision)
      const { directory, manifest } = publication
      const revision = manifest.buildRevision
      const receipt = {
        revision,
        ...(expectedInventoryRevision !== undefined && {
          inventoryRevision: expectedInventoryRevision,
        }),
      }
      const scope = digest(
        canonicalJson([
          revision,
          identity.scope,
          identity.id,
          identity.dimensions ?? {},
          section ?? null,
          ...((context && [context]) || []),
          ...(expectedInventoryRevision === undefined ? [] : [expectedInventoryRevision]),
        ]),
      )
      const invalidCursor = () =>
        new DocsError("DOCS_READ_CURSOR", "Invalid or stale Markdown cursor. Restart the read.", {
          field: "input.cursor",
        })
      const offset = chunkOffset(cursor, scope, invalidCursor)
      const reader =
        "reader" in publication ? publication.reader : createReader(manifest, publication.readText)
      const requested = context ?? (reader.lookup(identity)?.availability ? {} : undefined)
      const doc = reader.projection(identity, requested)
      const target = section === undefined ? doc : doc?.sections.find((item) => item.id === section)
      if (!target) return { ...receipt, status: "not-found" }
      const expected = "artifact" in publication ? publication.artifact(target.markdown) : undefined
      // One lookahead byte distinguishes EOF and identifies a partially read UTF-8 character.
      const bytes = await readArtifactRange(
        directory,
        relative(directory, await publication.artifactPath(target.markdown)),
        offset,
        maxBytes + 1,
        expected,
      )
      if (offset && (!bytes.length || (bytes[0]! & 0xc0) === 0x80)) throw invalidCursor()
      const end = utf8ChunkEnd(bytes, maxBytes)
      if (bytes.length && !end)
        throw new DocsError("DOCS_ARTIFACT_INTEGRITY", "Invalid UTF-8 Markdown.", {
          source: target.markdown,
        })
      const markdown = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        bytes.subarray(0, end),
      )
      return {
        ...receipt,
        status: "found",
        markdown,
        ...(end < bytes.length && { nextCursor: scope + ":" + (offset + end) }),
      }
    },
  }),
  defineOperation({
    id: "semantic.entities",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Discover published entity IDs, types and contexts by subject prefix or type. Read an ID with semantic.entity.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        subjectPrefix: text,
        type: text,
        ...semanticPins,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["revision", "entities"],
      properties: {
        revision: text,
        inventoryRevision: sha256,
        nextCursor: text,
        entities: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "type", "contexts"],
            properties: { id: text, type: text, contexts },
          },
        },
      },
    },
    async run(
      {
        subjectPrefix = "",
        type,
        limit = 25,
        cursor,
        ...pins
      }: SemanticPins & {
        subjectPrefix?: string
        type?: string
        limit?: number
        cursor?: string
      },
      host: Host,
    ) {
      const { reader, receipt } = await semantic(host, pins)
      const cursorFor = (id: string) =>
        digest(
          canonicalJson([
            receipt.revision,
            subjectPrefix,
            type ?? null,
            id,
            ...(receipt.inventoryRevision === undefined ? [] : [receipt.inventoryRevision]),
          ]),
        ) +
        ":" +
        id
      const after = cursor?.slice(65)
      if (cursor !== undefined && (!after || cursor !== cursorFor(after)))
        throw new DocsError(
          "DOCS_ENTITY_CURSOR",
          "Invalid or stale entity cursor. Restart the query.",
          { field: "input.cursor" },
        )
      const entities = []
      for await (const entity of reader.entities({ subjectPrefix, type, after })) {
        if (entities.length === limit)
          return { ...receipt, entities, nextCursor: cursorFor(entities[limit - 1]!.id) }
        entities.push({
          id: entity.id,
          type: entity.type,
          contexts: entity.variants.map((variant) => variant.context),
        })
      }
      return { ...receipt, entities }
    },
  }),
  defineOperation({
    id: "semantic.entity",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary: "Resolve an entity variant for a context, with optional inline relations.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...entityInput,
      properties: {
        ...entityInput.properties,
        includeRelations: {
          type: "boolean",
          description:
            "Return incoming and outgoing relations inline. Defaults to true. Set false to read relations separately with semantic.relations.",
        },
      },
    },
    output: {
      type: "object",
      required: ["id", "status", "revision"],
      properties: {
        id: text,
        revision: text,
        inventoryRevision: sha256,
        status: { enum: ["found", "not-found"] },
        type: text,
        resolution: entityResolution,
        relations: {
          type: "object",
          required: ["out", "in"],
          properties: { out: relationList, in: relationList },
        },
      },
      oneOf: [
        { properties: { status: { enum: ["found"] } }, required: ["type", "resolution"] },
        { properties: { status: { enum: ["not-found"] } } },
      ],
    },
    async run(
      {
        id,
        context = {},
        includeRelations = true,
        ...pins
      }: SemanticPins & {
        id: string
        context?: Context
        includeRelations?: boolean
      },
      host: Host,
    ) {
      const { reader, receipt } = await semantic(host, pins)
      const entity = await reader.entity(id)
      if (!entity) return { id, status: "not-found" as const, ...receipt }
      return {
        id,
        status: "found" as const,
        ...receipt,
        type: entity.type,
        resolution: await reader.resolve(id, context),
        ...(includeRelations && {
          relations: {
            out: await reader.relations(id, { context }),
            in: await reader.relations(id, { direction: "in", context }),
          },
        }),
      }
    },
  }),
  defineOperation({
    id: "semantic.relations",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Page through incoming or outgoing relations in one published semantic index. Reuse nextCursor with the same entity, direction, type and context.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...entityInput,
      properties: {
        ...entityInput.properties,
        direction: { enum: ["out", "in"] },
        type: relationName,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Relations per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["revision", "id", "status", "relations", "total"],
      properties: {
        revision: text,
        inventoryRevision: sha256,
        id: text,
        status: { enum: ["found", "not-found"] },
        relations: relationList,
        total: { type: "integer", minimum: 0 },
        nextCursor: text,
      },
    },
    async run(
      {
        id,
        context = {},
        direction = "out",
        type,
        limit = 25,
        cursor,
        ...pins
      }: SemanticPins & {
        id: string
        context?: Context
        direction?: "out" | "in"
        type?: RelationType
        limit?: number
        cursor?: string
      },
      host: Host,
    ) {
      const { reader, receipt } = await semantic(host, pins)
      const scope = digest(
        canonicalJson([
          receipt.revision,
          id,
          context,
          direction,
          type ?? null,
          ...(receipt.inventoryRevision === undefined ? [] : [receipt.inventoryRevision]),
        ]),
      )
      let offset = 0
      if (cursor !== undefined) {
        const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
        if (!match || match[1] !== scope)
          throw new DocsError(
            "DOCS_RELATION_CURSOR",
            "Invalid or stale relation cursor. Restart the query.",
            { field: "input.cursor" },
          )
        offset = Number(match[2])
      }
      const entity = await reader.entity(id)
      const relations = await reader.relations(id, { direction, type, context })
      if (offset && offset >= relations.length)
        throw new DocsError("DOCS_RELATION_CURSOR", "Relation cursor is outside the result set.", {
          field: "input.cursor",
        })
      const end = offset + limit
      return {
        ...receipt,
        id,
        status: entity ? "found" : "not-found",
        total: relations.length,
        relations: relations.slice(offset, end),
        ...(end < relations.length && { nextCursor: scope + ":" + end }),
      }
    },
  }),
  defineOperation({
    id: "semantic.trace",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Follow derivedFrom and contains from an entity to the facts it is built from. Each step has the entity's data and its source provenance (file, revision, lines).",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...entityInput,
      properties: {
        ...entityInput.properties,
        includeEditions: {
          type: "boolean",
          description:
            "Also follow derivesFrom, variantOf and supersedes relations with an explicit target edition.",
        },
        maxSteps: {
          type: "integer",
          minimum: 1,
          description:
            "Maximum number of entity/context pairs, including the start. Exceeding the limit returns DOCS_TRACE_LIMIT.",
        },
      },
    },
    output: {
      ...traceResolution,
      required: ["id", "status", "shardsRead", "revision"],
      properties: {
        ...traceResolution.properties,
        id: text,
        shardsRead: offset,
        revision: text,
        inventoryRevision: sha256,
      },
    },
    async run(
      {
        id,
        context = {},
        maxSteps,
        includeEditions,
        ...pins
      }: SemanticPins & {
        id: string
        context?: Context
        maxSteps?: number
        includeEditions?: boolean
      },
      host: Host,
    ) {
      const { reader, receipt } = await semantic(host, pins)
      return {
        id,
        ...receipt,
        ...(await reader.trace(id, context, { maxSteps, includeEditions })),
        shardsRead: reader.loaded().length,
      }
    },
  }),
  defineOperation({
    id: "docs.context",
    version: 1,
    reads: ["output", "upstream"],
    projectCode: "none",
    summary:
      "Resolve applicable knowledge from the published project or a public documentation export of an installed package. Inspect a logical document to explain its scoped dimensions, editions, provenance and fallbacks.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        batch: contextBatch,
        document: documentIdentity,
        query: text,
        context,
        page: { ...text, description: "Shared Site URL or route in the local publication." },
        package: text,
        export: text,
        intent: text,
        providers: paths,
        from: {
          ...text,
          description: "Consumer directory inside the project. Defaults to the project root.",
        },
      },
      oneOf: [
        {
          required: ["document"],
          additionalProperties: false,
          properties: { document: documentIdentity, context },
        },
        { required: ["batch"], additionalProperties: false, properties: { batch: contextBatch } },
        { required: ["query"], additionalProperties: false, properties: { query: text, context } },
        {
          required: ["query", "page"],
          additionalProperties: false,
          properties: { query: text, page: text },
        },
        {
          required: ["package", "export"],
          additionalProperties: false,
          properties: { package: text, export: text, from: text, context },
        },
        {
          required: ["intent", "providers"],
          additionalProperties: false,
          properties: { intent: text, providers: paths, from: text, context },
        },
      ],
    },
    output: { type: "object", required: ["status"], properties: { status: text } },
    async run(
      input: {
        document?: Identity
        batch?: ContextBatch
        query?: string
        page?: string
        context?: Context
        package?: string
        export?: string
        intent?: string
        providers?: string[]
        from?: string
      },
      host: Host,
    ) {
      if (input.document) {
        const publication = await publicationFor(host)
        const reader = createReader(publication.manifest, publication.readText)
        return {
          buildRevision: publication.manifest.buildRevision,
          inventoryRevision: verifiedInventory(publication),
          ...reader.context(input.document, {
            requested: input.context,
            edition: input.document.dimensions,
          }),
        }
      }
      if (input.batch) return batchContext(host, input.batch)
      let requested = input.context ?? {}
      if (input.intent !== undefined || input.package !== undefined) {
        return installedContext(await installedDirectory(host, input.from), input)
      }
      const { search, receipt, manifest, readText } = await searchIndex(host)
      const reader = createReader(manifest, readText)
      let from: Manifest["documents"][number] | undefined
      let remembered: Context | undefined
      if (input.page !== undefined) {
        if (!/^(?:https?:\/\/|\/(?!\/))/.test(input.page))
          throw new DocsError("DOCS_CONTEXT_PAGE", "Expected a Site URL or absolute route.", {
            field: "input.page",
          })
        const url = new URL(input.page, "https://docs.invalid")
        const target = reader.route(url.pathname)
        if (target.status !== "document") return { ...receipt, ...target }
        from = target.document
        if (manifest.dimensionDeclarations?.length) {
          const shared = sharedPageContext(
            {},
            url.searchParams.get("pm"),
            url.searchParams,
            projectReadingChoices(manifest.dimensionDeclarations),
          )
          requested = { ...from.identity.dimensions, ...shared }
          remembered = Object.fromEntries(
            [...url.searchParams]
              .filter(([key]) => key.startsWith("want."))
              .map(([key, value]) => [key.slice(5), value]),
          )
        } else
          requested = sharedPageContext(
            from.identity.dimensions,
            url.searchParams.get("pm"),
            url.searchParams,
            projectReadingChoices(manifest.dimensionDeclarations),
          )
      } else
        requested = readingContext(projectReadingChoices(manifest.dimensionDeclarations), requested)
      const scoped = contextualSearch(manifest, reader, requested, from, remembered)
      const documents = scoped.documents
      const gaps = new Map<string, { document: string; status: string; editions: Context[] }>()
      const matches = search.query(
        input.query!,
        manifest.dimensionDeclarations?.length
          ? { ...scoped.options, limit: 3 }
          : {
              context: requested,
              limit: 3,
              acceptDocument(variant) {
                const document = documents.get(variant)
                if (!document) return false
                const identity = document.identity
                const resolved = reader.resolveCompatible({ ...identity, dimensions: requested })
                if (resolved.status === "exact") return resolved.value.key === document.key
                const id = documentEntityId(identity)
                gaps.set(id, {
                  document: id,
                  status: resolved.status,
                  editions:
                    resolved.status === "ambiguous"
                      ? resolved.candidates
                      : resolved.status === "unsupported-context"
                        ? resolved.available
                        : [],
                })
                return false
              },
            },
      )
      for (const [id, result] of scoped.choices)
        if (!result.document) {
          gaps.set(id, {
            document: id,
            status: result.status,
            editions: result.candidates
              ? [...result.candidates]
              : result.availability.map((page) => page.dimensions),
          })
        }
      const results = await Promise.all(
        matches.results.map(async (match, position) => {
          const document = documents.get(match.document)!
          const projection = match.projection
            ? reader.projection(document.identity, match.context)
            : document
          const section = projection?.sections.find((section) => {
            const id = sectionEntityId(document.identity, section.id)
            return (
              variantId(id, match.context) === match.section ||
              variantId(id, document.identity.dimensions) === match.section
            )
          })
          const heading = match.subheading ? match.route.split("#")[1] : undefined
          const excerpt =
            section &&
            (await reader.read(
              document.identity,
              section.id,
              heading,
              match.projection ? match.context : undefined,
            ))
          if (!excerpt)
            throw new DocsError(
              "DOCS_SEARCH_INVALID",
              "Search result does not match a published section or heading.",
              { source: match.route },
            )
          const resolution = scoped.choices.get(documentEntityId(document.identity))
          const limit = 1600
          const route = (manifest.basePath ?? "") + match.route
          const { rank, citation } = retrievalHit(
            { ...match, route },
            receipt.buildRevision,
            position + 1,
            receipt.inventoryRevision,
          )
          return {
            title: match.title,
            route,
            rank,
            citation,
            document: match.document,
            section: match.section,
            context: match.context,
            markdown: excerpt.markdown.slice(0, limit),
            truncated: excerpt.markdown.length > limit,
            ...(resolution?.status === "fallback" && { fallback: resolution.reasons }),
            provenance: section.provenance,
          }
        }),
      )
      return {
        status: results.length ? "found" : "no-applicable-results",
        ...receipt,
        context: requested,
        results,
        gaps: [...gaps.values()].slice(0, 3),
        totalGaps: gaps.size,
      }
    },
  }),
  defineOperation({
    id: "docs.search",
    version: 1,
    reads: ["output"],
    projectCode: "none",
    summary:
      "Find the sections that answer a question, ranked by BM25, in the editions the context allows. Use it when you do not know an entity ID; results include section and document IDs for docs_read and semantic_trace.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["query"],
      additionalProperties: false,
      properties: {
        query: {
          ...text,
          description: "Words to look for, in any language the documentation uses.",
        },
        context: {
          ...context,
          description: 'Edition, such as { "locale": "fr" }. Pages without editions always match.',
        },
        limit: { type: "integer", description: "Results per page, 1 to 20. Default 5." },
        cursor: {
          ...text,
          description:
            "Continue the same query and context using nextCursor from the previous page.",
        },
        expectedBuildRevision: buildRevisionPin,
        expectedInventoryRevision: searchInventoryPin,
      },
    },
    output: {
      type: "object",
      required: ["query", "terms", "results", "indexRevision", "buildRevision"],
      properties: {
        query: text,
        terms: paths,
        results: searchResults,
        indexRevision: sha256,
        buildRevision: text,
        inventoryRevision: sha256,
        nextCursor: text,
      },
    },
    async run(
      {
        query,
        context,
        limit = 5,
        cursor,
        expectedBuildRevision,
        expectedInventoryRevision,
      }: {
        query: string
        context?: Context
        limit?: number
        cursor?: string
        expectedBuildRevision?: string
        expectedInventoryRevision?: string
      },
      host: Host,
    ) {
      if (limit < 1 || limit > 20)
        throw new DocsError("DOCS_OPERATION_INPUT", "limit must be from 1 to 20.", {
          field: "input.limit",
        })
      const { search, receipt, manifest, readText } = await searchIndex(
        host,
        expectedBuildRevision,
        expectedInventoryRevision,
      )
      context = readingContext(projectReadingChoices(manifest.dimensionDeclarations), context)
      const scope = digest(
        canonicalJson([
          receipt.buildRevision,
          receipt.indexRevision,
          query,
          context ?? {},
          ...(receipt.inventoryRevision === undefined ? [] : [receipt.inventoryRevision]),
        ]),
      )
      const invalid = () =>
        new DocsError("DOCS_SEARCH_CURSOR", "Invalid or stale search cursor. Restart the query.", {
          field: "input.cursor",
        })
      let offset = 0
      if (cursor !== undefined) {
        const match = /^([0-9a-f]{64}):([1-9][0-9]{0,14})$/.exec(cursor)
        if (!match || match[1] !== scope) throw invalid()
        offset = Number(match[2])
      }
      const filters =
        manifest.dimensionDeclarations?.length &&
        (Object.keys(context).length ||
          manifest.documents.some((page) => page.availability || page.contextVariants?.length))
          ? contextualSearch(manifest, createReader(manifest, readText), context).options
          : { context }
      const found = search.query(query, { ...filters, offset, limit: limit + 1 })
      if (offset && !found.results.length) throw invalid()
      return {
        ...found,
        results: found.results.slice(0, limit).map((result, position) => {
          const { rank, citation } = retrievalHit(
            result,
            receipt.buildRevision,
            offset + position + 1,
            receipt.inventoryRevision,
          )
          return { ...result, rank, citation }
        }),
        ...receipt,
        ...(found.results.length > limit && { nextCursor: scope + ":" + (offset + limit) }),
      }
    },
  }),
  defineOperation({
    id: "docs.eval",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "none",
    summary:
      "Run the retrieval evaluation: does search find the expected section, in the asked edition, citing the expected source?",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        run: {
          type: "string",
          pattern: "^isolated-[a-zA-Z0-9]{6}$",
          description: "Read the publication produced by docs build --isolated.",
        },
        threshold: { type: "number", minimum: 0, maximum: 1 },
        answers: text,
        suggestions: { type: "boolean" },
        dataset: {
          ...text,
          description: "Project-relative dataset path. Default content/evals/retrieval.json.",
        },
        expectedDatasetRevision: { ...sha256, description: "Require these exact dataset bytes." },
        expectedIndexRevision: { ...sha256, description: "Require this published search index." },
        expectedInventoryRevision: searchInventoryPin,
      },
    },
    output: {
      type: "object",
      required: [
        "schemaVersion",
        "status",
        "k",
        "minimumRecall",
        "recall",
        "mrr",
        "citations",
        "questions",
        "dataset",
        "datasetRevision",
        "indexRevision",
        "buildRevision",
      ],
      properties: {
        schemaVersion: { enum: [1] },
        status: { enum: ["pass", "fail"] },
        k: { type: "integer" },
        minimumRecall: { type: "number" },
        recall: { type: "number", minimum: 0, maximum: 1 },
        mrr: { type: "number", minimum: 0, maximum: 1 },
        citations: {
          type: "object",
          required: ["checked", "correct"],
          properties: { checked: offset, correct: offset },
        },
        answersRevision: sha256,
        answers: { type: "object", required: ["checked", "passed"] },
        gaps: {
          type: "array",
          items: { type: "object", required: ["id", "question", "suggestion"] },
        },
        questions: retrievalQuestions,
        dataset: text,
        datasetRevision: sha256,
        indexRevision: sha256,
        buildRevision: text,
        inventoryRevision: sha256,
      },
    },
    async run(
      {
        run,
        threshold,
        answers,
        suggestions,
        dataset = "content/evals/retrieval.json",
        expectedDatasetRevision,
        expectedIndexRevision,
        expectedInventoryRevision,
      }: {
        run?: string
        threshold?: number
        answers?: string
        suggestions?: boolean
        dataset?: string
        expectedDatasetRevision?: string
        expectedIndexRevision?: string
        expectedInventoryRevision?: string
      },
      { root }: Host,
    ) {
      const path = resolve(root, dataset)
      const local = relative(resolve(root), path)
      if (!local || local.startsWith("..") || isAbsolute(local))
        throw new DocsError("DOCS_OPERATION_INPUT", "The dataset must be inside the project.", {
          field: "input.dataset",
        })
      const projectRoot = await realpath(root)
      const actual = await realpath(path).catch(() => {
        throw new DocsError("DOCS_SOURCE_MISSING", "No retrieval dataset.", { source: dataset })
      })
      const resolved = relative(projectRoot, actual)
      if (!resolved || resolved === ".." || resolved.startsWith(".." + sep) || isAbsolute(resolved))
        throw new DocsError("DOCS_OPERATION_INPUT", "The dataset must be inside the project.", {
          field: "input.dataset",
        })
      const bytes = await readFile(actual)
      const datasetRevision = digest(bytes)
      if (expectedDatasetRevision && expectedDatasetRevision !== datasetRevision)
        throw new DocsError(
          "DOCS_EVAL_REVISION",
          "The retrieval dataset differs from the expected revision.",
          { source: dataset },
        )
      const parsed: unknown = JSON.parse(bytes.toString("utf8"))
      const issues = validateSchema(datasetSchema, parsed, "dataset")
      if (issues.length)
        throw new DocsError("DOCS_EVAL_INVALID", `${issues[0]!.path}: ${issues[0]!.message}`, {
          source: dataset,
        })
      const runRoot = run ? resolve(projectRoot, ".docs-sdk", run) : projectRoot
      if (run && (await realpath(runRoot)) !== runRoot)
        throw new DocsError("DOCS_RUN_DIRECTORY", "Expected a local private build directory.")
      const {
        search,
        receipt,
        manifest,
        readText,
        path: indexPath,
      } = await searchIndex({ root: runRoot }, undefined, expectedInventoryRevision)
      if (expectedIndexRevision && expectedIndexRevision !== receipt.indexRevision)
        throw new DocsError(
          "DOCS_EVAL_REVISION",
          "The search index differs from the expected revision.",
          { source: indexPath },
        )
      const tasks = parsed as RetrievalDataset
      if (
        tasks.questions.some(
          (q) =>
            q.expect.answer &&
            !q.expect.answer.contains.length &&
            !q.expect.answer.citations?.length,
        )
      )
        throw new DocsError(
          "DOCS_EVAL_INVALID",
          "Each answer needs at least one text or citation assertion.",
          { source: dataset },
        )
      const reader = manifest.dimensionDeclarations?.length
        ? createReader(manifest, readText)
        : undefined
      const retrieval = evaluateRetrieval(
        threshold === undefined ? tasks : { ...tasks, minimumRecall: threshold },
        reader
          ? {
              query(query, options) {
                const requested = readingContext(
                  projectReadingChoices(manifest.dimensionDeclarations),
                  options?.context,
                )
                return search.query(query, {
                  ...contextualSearch(manifest, reader, requested).options,
                  limit: options?.limit,
                })
              },
            }
          : search,
      )
      let submission: EvaluationAnswers | undefined
      let answersRevision: string | undefined
      if (answers) {
        const path = await realpath(resolve(projectRoot, answers))
        const local = relative(projectRoot, path)
        if (!local || local === ".." || local.startsWith(".." + sep) || isAbsolute(local))
          throw new DocsError("DOCS_OPERATION_INPUT", "The answers must be inside the project.", {
            field: "input.answers",
          })
        const bytes = await readFile(path)
        answersRevision = digest(bytes)
        const input = JSON.parse(bytes.toString("utf8"))
        const errors = validateSchema(answersSchema, input, "answers")
        if (errors.length)
          throw new DocsError("DOCS_EVAL_INVALID", errors[0]!.message, { source: answers })
        submission = input
      }
      const judged = evaluateAnswers(tasks, submission)
      const gaps = retrieval.questions.flatMap((row, index) =>
        !row.hit || row.cited === false
          ? [
              {
                id: row.id,
                question: tasks.questions[index]!.question,
                expected: tasks.questions[index]!.expect,
                retrieved: row.top,
                suggestion: !row.hit
                  ? "Check the expected section for the reader's terminology, then rebuild and rerun the same dataset."
                  : "Check provenance for the expected section and update the authoritative source.",
              },
            ]
          : [],
      )
      return {
        dataset,
        datasetRevision,
        ...receipt,
        ...retrieval,
        ...(suggestions && { gaps }),
        ...(judged.checked || submission
          ? { answers: judged, ...(answersRevision && { answersRevision }) }
          : {}),
        status: retrieval.status === "pass" && judged.checked === judged.passed ? "pass" : "fail",
      }
    },
  }),
  defineOperation({
    id: "docs.migrate",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    summary:
      "Compile another documentation system's content into a Docs SDK migration plan: pages with IDs, routes and order, redirects for changed URLs, and located diagnostics for what does not carry over. Writes nothing.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      required: ["from"],
      additionalProperties: false,
      properties: {
        ...migrationSource,
        includeContent: {
          type: "boolean",
          description: "Include the exact candidate text of each output file.",
        },
      },
    },
    output: {
      type: "object",
      required: [
        "from",
        "source",
        "target",
        "summary",
        "pages",
        "redirects",
        "diagnostics",
        "planRevision",
        "skipped",
        "files",
      ],
      properties: {
        ...migrationOutputFields,
        from: { enum: [...migrationFrameworks] },
        source: text,
        summary: migrationSummary,
        config: {
          type: "object",
          description:
            "With i18n: the dimensions, editions and urls settings that keep the Fumadocs language URLs.",
        },
        pages: { type: "array", items: migrationRows.pages },
        diagnostics: { type: "array", items: migrationRows.diagnostics },
        files: {
          type: "array",
          items: {
            ...migrationRows.files,
            properties: { ...migrationRows.files.properties, text: { type: "string" } },
          },
        },
      },
    },
    run: (input: Parameters<typeof migrateDocumentation>[1], { root }: Host) =>
      migrateDocumentation(root, input),
  }),
  defineOperation({
    id: "docs.migrate.page",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Review one section of a Fumadocs migration in pages. Pass the returned planRevision as expectedPlan when continuing or changing sections.",
    input: {
      type: "object",
      required: ["from", "section"],
      additionalProperties: false,
      dependentRequired: { offset: ["expectedPlan"] },
      properties: {
        ...migrationSource,
        section: { enum: Object.keys(migrationRows) },
        offset,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Rows per page. Default 25.",
        },
        expectedPlan: {
          ...sha256,
          description: "Pin the migration plan revision returned by the first read.",
        },
      },
    },
    output: {
      type: "object",
      required: ["planRevision", "target", "summary", "section", "total", "items"],
      properties: {
        planRevision: sha256,
        target: text,
        sourceBasePath: text,
        section: { enum: Object.keys(migrationRows) },
        total: offset,
        nextOffset: sourceLine,
        summary: migrationSummary,
        items: { type: "array" },
      },
      oneOf: Object.entries(migrationRows).map(([section, items]) => ({
        properties: { section: { enum: [section] }, items: { type: "array", items } },
      })),
    },
    run: (input: Parameters<typeof migrationPage>[1], { root }: Host) => migrationPage(root, input),
  }),
  defineOperation({
    id: "docs.migrate.file",
    version: 1,
    reads: ["sources"],
    projectCode: "none",
    effect: "read",
    changes: [],
    idempotent: true,
    summary:
      "Read one candidate file from a pinned migration plan in bounded UTF-8 chunks. Repeat the same request with nextCursor and concatenate the text.",
    input: {
      type: "object",
      required: ["from", "path", "expectedPlan"],
      additionalProperties: false,
      properties: {
        ...migrationSource,
        path: {
          ...text,
          description:
            "Candidate path relative to the target folder, as returned in the files section of the plan.",
        },
        expectedPlan: {
          ...sha256,
          description: "Migration plan revision from the reviewed file list.",
        },
        maxBytes: {
          ...chunkByteLimit,
          description: "Maximum UTF-8 bytes of text per response. Default 8192.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: ["target", "planRevision", "file", "text"],
      properties: {
        target: text,
        planRevision: sha256,
        file: migrationRows.files,
        text: { type: "string" },
        nextCursor: text,
      },
    },
    run: (input: Parameters<typeof migrationFile>[1], { root }: Host) => migrationFile(root, input),
  }),
  defineOperation({
    id: "docs.migrate.apply",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "none",
    summary:
      "Write reviewed pages, metadata and redirects to a new folder atomically. Pass expectedPlan to require the reviewed bytes and recognize an identical retry.",
    effect: "write",
    changes: ["sources", "host-state"],
    idempotent: true,
    input: {
      type: "object",
      required: ["from"],
      additionalProperties: false,
      properties: {
        ...migrationSource,
        revert: {
          type: "boolean",
          description:
            "Move unmodified output of the reviewed plan out of the project content tree.",
        },
        expectedPlan: {
          type: "string",
          pattern: "^[0-9a-f]{64}$",
          description: "Revision returned by the reviewed migration plan.",
        },
        target: {
          ...text,
          description:
            "The folder to create, content/pages/<scope> (the default). It must not exist.",
        },
      },
    },
    output: {
      type: "object",
      required: ["status", "target", "planRevision", "written", "skipped", "redirects", "next"],
      properties: {
        ...migrationOutputFields,
        status: { enum: ["applied", "already-current", "reverted"] },
        written: paths,
        next: text,
      },
    },
    run: (input: Parameters<typeof applyMigration>[1], { root }: Host) =>
      applyMigration(root, input),
  }),
  defineOperation({
    id: "docs.review",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Review a pinned publication against current sources, organize maintenance tasks, and check the documentation quality gate.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...snapshotPinInput,
      required: ["against", "baselinePin"],
      properties: {
        ...snapshotPinInput.properties,
        against: text,
        baselinePin: sha256,
        gate: { enum: ["report", "errors", "strict"] },
      },
    },
    output: {
      type: "object",
      required: [
        "schemaVersion",
        "status",
        "gate",
        "snapshotRevision",
        "impact",
        "contracts",
        "tasks",
      ],
      properties: {
        schemaVersion: { enum: [1] },
        status: { enum: ["pass", "fail"] },
        gate: {
          type: "object",
          required: ["policy", "reasons"],
          properties: { policy: { enum: ["report", "errors", "strict"] }, reasons: paths },
        },
        snapshotRevision: sha256,
        impact: { type: "object" },
        contracts: { type: "object" },
        tasks: {
          type: "array",
          items: {
            type: "object",
            required: ["action", "target"],
            properties: {
              action: { enum: ["restore-route", "review-document", "repair-contract"] },
              target: text,
              sectionIds: paths,
              changedSources: paths,
              dependencyCauses: paths,
              finding: { type: "object" },
            },
          },
        },
      },
    },
    async run(input: import("./maintenance.js").DocumentationReviewOptions, { root }: Host) {
      const { documentationReview } = await import("./maintenance.js")
      return documentationReview(root, input)
    },
  }),
  defineOperation({
    id: "docs.impact",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Explain changes to documents, sections, entities and their public asset links. Semantic mode compares facts and section content; files mode attributes changes to the published sources and asset links.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: impactInput,
    output: {
      type: "object",
      required: [
        "mode",
        "current",
        "baseline",
        "coverage",
        "recommendation",
        "changes",
        "documents",
        "entities",
      ],
      properties: {
        ...impactSummary,
        assetDependants: { type: "array", items: impactAsset },
        changes: { type: "array", items: impactRows.changes },
        documents: { type: "array", items: impactRows.documents },
        entities: {
          type: "object",
          additionalProperties: {
            type: "array",
            items: {
              oneOf: [
                text,
                {
                  type: "object",
                  required: ["variant", "change", "causes"],
                  properties: entityChange,
                },
              ],
            },
          },
        },
      },
    },
    run: (input: NonNullable<Parameters<typeof impact>[1]>, { root }: Host) => impact(root, input),
  }),
  defineOperation({
    id: "docs.impact.page",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Read one page of an impact section. Continue with the same options, the returned current snapshot as expectedSnapshot, and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...impactInput,
      required: ["section"],
      dependentRequired: { ...impactInput.dependentRequired, cursor: ["expectedSnapshot"] },
      properties: {
        ...impactInput.properties,
        section: impactSection,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Rows per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      type: "object",
      required: [
        "mode",
        "current",
        "baseline",
        "coverage",
        "recommendation",
        "reportRevision",
        "section",
        "total",
        "items",
      ],
      properties: {
        ...impactHeader,
        reportRevision: sha256,
        section: impactSection,
        total: offset,
        items: { type: "array" },
        nextCursor: text,
      },
      oneOf: Object.entries(impactRows).map(([section, items]) => ({
        properties: { section: { enum: [section] }, items: { type: "array", items } },
      })),
    },
    run: (input: Parameters<typeof impactPage>[1], { root }: Host) => impactPage(root, input),
  }),
  defineOperation({
    id: "contracts.check",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Check documentation contracts, optionally only for what changed since the last build.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: contractCheckInput,
    output: contractCheckOutput,
    run: (input: NonNullable<Parameters<typeof check>[1]>, { root }: Host) => check(root, input),
  }),
  defineOperation({
    id: "contracts.check.page",
    version: 1,
    reads: ["sources", "output", "host-state"],
    projectCode: "required",
    summary:
      "Read bounded pages of contract findings. Continue with the same request, the returned snapshotRevision as expectedSnapshot, and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...contractCheckInput,
      dependentRequired: { ...contractCheckInput.dependentRequired, cursor: ["expectedSnapshot"] },
      properties: {
        ...contractCheckInput.properties,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Findings per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      ...contractCheckOutput,
      required: [...contractCheckOutput.required, "reportRevision", "total"],
      properties: {
        ...contractCheckOutput.properties,
        reportRevision: sha256,
        total: offset,
        nextCursor: text,
      },
    },
    run: (input: Parameters<typeof checkPage>[1], { root }: Host) => checkPage(root, input),
  }),
  defineOperation({
    id: "docs.derivations",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Report missing, untracked, stale, and current derived editions and their sources. Filter by target context or inspect the editions affected by a source.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: derivationInput,
    output: derivationOutput,
    run: (input: Parameters<typeof reportDerivations>[1], { root }: Host) =>
      reportDerivations(root, input),
  }),
  defineOperation({
    id: "docs.derivations.page",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Read one page of derivations. Continue with the same filters, source snapshot and nextCursor.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...derivationInput,
      dependentRequired: { cursor: ["expectedSnapshot"] },
      properties: {
        ...derivationInput.properties,
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Rows per page. Default 25.",
        },
        cursor: text,
      },
    },
    output: {
      ...derivationOutput,
      required: [...derivationOutput.required, "reportRevision", "total"],
      properties: {
        ...derivationOutput.properties,
        reportRevision: sha256,
        total: offset,
        nextCursor: text,
      },
    },
    run: (input: Parameters<typeof derivationsPage>[1], { root }: Host) =>
      derivationsPage(root, input),
  }),
  defineOperation({
    id: "docs.derivations.plan",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary: "Review the exact source and target revisions to acknowledge as a batch.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      ...derivationSelection,
      properties: {
        ...derivationSelection.properties,
        sourceReview: {
          ...text,
          description:
            "The sourceReview returned by a report with the same selection before editing.",
        },
      },
    },
    output: {
      type: "object",
      required: ["snapshotRevision", "rows"],
      properties: { snapshotRevision: sha256, rows: derivationRows, review: text },
    },
    run: (input: Parameters<typeof planDerivationConfirmation>[1], { root }: Host) =>
      planDerivationConfirmation(root, input),
  }),
  defineOperation({
    id: "docs.derivations.migrate",
    version: 1,
    reads: ["output", "upstream"],
    projectCode: "none",
    summary:
      "Export a derivation lock that preserves the source revisions recorded by a legacy publication.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["publication"],
      properties: { publication: text },
    },
    output: {
      type: "object",
      required: ["schemaVersion", "acknowledgements"],
      properties: {
        schemaVersion: { enum: [1] },
        acknowledgements: {
          type: "object",
          additionalProperties: {
            type: "object",
            additionalProperties: derivationPin,
          },
        },
      },
    },
    run: ({ publication }: { publication: string }, { root }: Host) =>
      migrateDerivations(root, publication),
  }),
  defineOperation({
    id: "docs.derivations.confirm",
    version: 1,
    reads: ["sources", "host-state"],
    projectCode: "required",
    summary:
      "Acknowledge a reviewed batch after revalidating sources, targets, and the acknowledgement lock.",
    effect: "write",
    changes: ["sources", "host-state"],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      required: ["review"],
      properties: { review: text },
    },
    output: {
      type: "object",
      required: ["status", "applied"],
      properties: {
        status: { enum: ["applied", "already_current"] },
        applied: { type: "boolean" },
        file: text,
      },
    },
    run: ({ review }: { review: string }, { root }: Host) => confirmDerivations(root, review),
  }),
]

/** Append one line per state-changing operation. The log records what was requested and how it ended, not inputs. */
export async function audit(root: string, record: AuditRecord) {
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  await appendFile(
    resolve(root, ".docs-sdk/audit.jsonl"),
    JSON.stringify({ at: new Date().toISOString(), ...record }) + "\n",
  )
}

/** Only an explicitly trusted project may contribute executable operations. */
export async function projectOperations(
  root: string,
  includeExtensions: boolean,
  allowProjectCode: boolean,
): Promise<readonly Operation<any, any, Host>[]> {
  if (!includeExtensions) return operations
  if (!allowProjectCode)
    throw new DocsError(
      "DOCS_PROJECT_CODE_DENIED",
      "Discovering extension operations requires project code.",
    )
  const project = await loadProject(root, await capture(root))
  const extra: readonly Operation<any, any, Host>[] = project.registry?.operations ?? []
  const ids = new Set(operations.map((item) => item.id))
  for (const item of extra) {
    if (
      ids.has(item.id) ||
      (item.effect === "read" && item.changes.some((change) => change !== "host-state"))
    )
      throw new DocsError(
        "DOCS_EXTENSION_CONFLICT",
        "Conflicting operation ID or state change declaration.",
        { field: item.id },
      )
    ids.add(item.id)
  }
  return [...operations, ...extra]
}

export function execute(
  root: string,
  request: OperationRequest,
  allow: readonly OperationEffect[] = ["read", "write"],
  allowProjectCode = true,
  registry: readonly Operation<any, any, Host>[] = operations,
  signal?: AbortSignal,
) {
  return executeOperation(registry, request, {
    host: { root, signal },
    allow,
    allowProjectCode,
    digest,
    onAudit: (record) => audit(root, record),
  })
}
