import { normalizeProject, project, type SourceHostOptions } from "./project.js"
import {
  buildSemanticIndex,
  type DerivationOptions,
  type Document,
  type ProjectionCache,
} from "@docs-sdk-dev/core"
import { readDerivationLock } from "./derivation-lock.js"
import { digest } from "./digest.js"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project-snapshot.js"

export function projectDerivationOptions(
  snapshot?: Snapshot,
  definition?: Pick<DerivationOptions, "dimensions" | "dimensionDeclarations" | "editions">,
): Omit<DerivationOptions, "filter"> {
  return {
    dimensions: definition?.dimensions,
    dimensionDeclarations: definition?.dimensionDeclarations,
    editions: definition?.editions,
    acknowledgements: snapshot && readDerivationLock(snapshot).acknowledgements,
  }
}

type SemanticInputs = Pick<ProjectDefinition, "registry" | "entities" | "relations"> &
  Pick<DerivationOptions, "dimensions" | "dimensionDeclarations" | "editions">

/** Index the captured analysis inputs for any host. Restricted or incomplete views omit derivation checks. */
export function analyzeProjectSemantics(
  documents: readonly Document[],
  definition: SemanticInputs,
  {
    snapshot,
    derivations = true,
    build = buildSemanticIndex,
  }: { snapshot?: Snapshot; derivations?: boolean; build?: typeof buildSemanticIndex } = {},
) {
  const { registry, entities, relations } = definition
  return build(documents, {
    digest,
    registry,
    entities,
    relations,
    ...(derivations && { derivations: projectDerivationOptions(snapshot, definition) }),
  })
}

type PageAssemblyCache = ReturnType<typeof import("./project.js").createPageAssemblyCache>
type AnalysisOptions = {
  sourceHost?: SourceHostOptions
  includeModule?: boolean
  moduleDirectory?: string
  includeDrafts?: boolean
  editorSource?: boolean
  renderPlan?: boolean
  parsePlainMarkdown?: NonNullable<Parameters<typeof project>[5]>["parsePlainMarkdown"]
  projections?: ProjectionCache
  assemblies?: PageAssemblyCache
  /** A live host can reuse Source results and in-flight generators independently of page assemblies on disk. */
  sourceAssemblies?: PageAssemblyCache
}

/** Prepare Sources against one captured inventory. Hosts commit the transaction only after successful delivery. */
export async function prepareProjectAnalysis(
  root: string,
  snapshot: Snapshot,
  {
    sourceHost,
    includeModule,
    moduleDirectory,
    includeDrafts,
    editorSource,
    renderPlan,
    parsePlainMarkdown,
    projections,
    assemblies,
    sourceAssemblies,
  }: AnalysisOptions = {},
) {
  const sources = sourceAssemblies?.sources?.begin()
  const normalized = await normalizeProject(root, snapshot, undefined, includeModule, {
    sourceCache: sources,
    generationExecutor: sourceAssemblies?.generation,
    ...sourceHost,
    moduleDirectory,
    includeDrafts,
  })
  const definition = await normalized.prepareSources()
  let model: ReturnType<typeof project> | undefined
  const assemble = () =>
    (model ??= project(snapshot, definition, undefined, projections, assemblies, {
      includeDrafts,
      editorSource,
      renderPlan,
      parsePlainMarkdown,
    }))
  return {
    snapshot,
    definition,
    get model() {
      return assemble()
    },
    compile: () => assemble().compile(),
    commitSources: () => sources?.commit(),
  }
}
