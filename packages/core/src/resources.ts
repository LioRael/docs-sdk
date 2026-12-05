export { dimensionDataPath, parseDimensionData, resolveDimensionData } from "./dimension-data.js"
export {
  defineBuildProfile,
  type BuildProfile,
  type BuildEntry,
  type BuildInput,
  type ResourceBundle,
} from "./resource-build.js"
import {
  buildResourceGroups,
  selectBuildProfile,
  type BuildProfile,
  type BuildInput,
} from "./resource-build.js"
import {
  createGenerationExecutor,
  type GenerationOutputs,
  generationKey,
  type GenerationRevision,
  type GenerationPlan,
} from "./generation.js"
import {
  matchesCondition,
  validateContext,
  type Condition,
  type ContextPolicy,
} from "@docs-sdk-dev/reader"
import {
  canonicalJson,
  contextKey,
  isEntityId,
  resolveContext,
  variantId,
  type Context,
  type EntityInput,
} from "./semantic.js"
import { DocsError, type Provenance, type ReadSource } from "./model.js"
export {
  discover,
  filePattern,
  discoverProjectResources,
  projectResourceFile,
  type ProjectResourceDiscovery,
  type ResourceDiscovery,
} from "./resource-discovery.js"
import type { ResourceDiscovery } from "./resource-discovery.js"
import { readDimensionData } from "./dimension-data.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import type { JsonValue } from "./content-schema.js"
import { isSourceAssetPath } from "./source-path.js"
import { defineSource, type SourceContext, type SourceInstance } from "./source.js"

export interface ResourceVariant {
  id: string
  context: Context
}
export interface ResourceSource extends ResourceVariant {
  source: string
  priority?: number
}
export interface ResourceStep {
  validatorVersion?: string
  /** Tie breaker between equally short, maximally specific paths; priorities accumulate along the path. */
  priority?: number
  id: string
  version: string
  /** The entity type to which this transformation applies. */
  kind: string
  from: Context
  to: Context
  inputs?: readonly string[]
  supports?(text: string, execution: ResourceExecution): boolean | Promise<boolean>
  transform(
    text: string,
    execution: ResourceExecution & { stage(path: string, text: string): void },
  ): string | Promise<string>
  validate?(text: string, execution: ResourceExecution): void | Promise<void>
}
export interface ResourceExecution {
  files?: ReadonlyMap<string, string>
  resource: ResourceVariant
  inputs: ReadonlyMap<string, string>
  signal?: AbortSignal
}
export interface ResourceProject {
  revision?: GenerationRevision
  validation?: {
    id: string
    version: string
    when?: Condition
    inputs?: readonly string[]
    validate(text: string, execution: ResourceExecution): void | Promise<void>
  }
  id: string
  buildProfiles?: readonly BuildProfile[]
  policy?: ContextPolicy
  discover?: readonly ResourceDiscovery[]
  /** Captured metadata keyed by the published resource ID. */
  data?: {
    path: string
    schema: StandardSchemaV1<unknown, Record<string, Record<string, JsonValue>>>
  }
  sources: readonly ResourceSource[]
  steps: readonly ResourceStep[]
  /** Only these requests are materialized by the publication provider. */
  fallbacks?: readonly { id: string; requested: Context; use: Context }[]
  targets: readonly ResourceVariant[]
}
/** Declare which authored inputs and ordered transformations can satisfy the target variants. */
export function defineDerivation({
  inputs,
  ...definition
}: Omit<ResourceProject, "sources"> & { inputs: readonly ResourceSource[] }): ResourceProject {
  return {
    ...definition,
    revision: definition.revision ?? { implementation: "1" },
    sources: inputs,
  }
}
export type ResourcePlan =
  | {
      status: "authored" | "generatable"
      source: ResourceSource
      steps: string[]
      context: Context
    }
  | {
      status: "fallback"
      requestedContext: Context
      source: ResourceSource
      steps: string[]
      context: Context
    }
  | { status: "unavailable" | "cycle" | "ambiguous" | "incompatible"; candidates: string[] }

function problem(source: string, message: string) {
  return new DocsError("DOCS_RESOURCE_INVALID", message, { source })
}

/** All planning reads declarative descriptors only. Executable steps run on the producer. */
export function createResourceResolver(project: ResourceProject) {
  const names = new Set<string>()
  const steps = new Map<string, ResourceStep>()
  for (const source of project.sources) {
    const name = variantId(source.id, source.context)
    if (source.priority !== undefined && !Number.isSafeInteger(source.priority))
      throw problem(name, "Resource priority must be a safe integer.")
    if (!isEntityId(source.id) || !source.source || names.has(name))
      throw problem(name, "Expected a unique, file-backed resource variant.")
    names.add(name)
  }
  for (const step of project.steps) {
    if (step.priority !== undefined && !Number.isSafeInteger(step.priority))
      throw problem(step.id, "Transformer priority must be a safe integer.")
    if (
      !step.id ||
      steps.has(step.id) ||
      !step.version ||
      !step.kind ||
      !Object.keys(step.to).length
    )
      throw problem(
        step.id,
        "Expected a unique transformer ID, version, resource kind and target selector.",
      )
    steps.set(step.id, step)
  }
  const fallbacks = new Map<string, Context>()
  for (const rule of project.fallbacks ?? []) {
    const key = variantId(rule.id, rule.requested)
    if (
      !isEntityId(rule.id) ||
      fallbacks.has(key) ||
      contextKey(rule.requested) === contextKey(rule.use)
    )
      throw problem(key, "Expected a distinct resource fallback with a different destination.")
    fallbacks.set(key, rule.use)
  }
  function direct(request: ResourceVariant): ResourcePlan {
    if (project.policy) {
      const validation = validateContext(project.policy, request.context)
      if (!validation.valid)
        return {
          status: "incompatible",
          candidates: validation.reasons
            .map((item) => item.key + "=" + item.value + " (" + item.reason + ")")
            .sort(),
        }
    }
    const sources = project.sources.filter((s) => s.id === request.id)
    const authored = resolveContext(sources, request.context)
    if (authored.status === "exact")
      return {
        status: "authored",
        source: authored.value,
        steps: [],
        context: authored.value.context,
      }
    if (authored.status === "ambiguous")
      return { status: "ambiguous", candidates: authored.candidates.map(contextKey).sort() }
    type Path = {
      priority?: number
      source: ResourceSource
      context: Context
      steps: string[]
      seen: Set<string>
    }
    let frontier: Path[] = sources.map((source) => ({
      source,
      priority: source.priority,
      context: source.context,
      steps: [],
      seen: new Set([contextKey(source.context)]),
    }))
    const visited = new Map<string, number>()
    const cycles = new Set<string>()
    let budget = 4096
    while (frontier.length) {
      const next: Path[] = []
      for (const path of frontier)
        for (const step of steps.values()) {
          if (!request.id.startsWith(step.kind + ":") || !matchesCondition(step.from, path.context))
            continue
          const context = { ...path.context, ...step.to }
          if (project.policy && !validateContext(project.policy, context).valid) continue
          const key = contextKey(context)
          if (key === contextKey(path.context)) continue
          if (path.seen.has(key)) {
            cycles.add(step.id)
            continue
          }
          if ((visited.get(key) ?? Infinity) < path.steps.length + 1) continue
          if (--budget < 0)
            throw problem(
              request.id,
              "Derivation planning exceeded its path budget. Narrow the applicable transformations.",
            )
          visited.set(key, path.steps.length + 1)
          const priority = (path.priority ?? 0) + (step.priority ?? 0)
          if (!Number.isSafeInteger(priority))
            throw problem(step.id, "Derivation priorities exceed the safe integer range.")
          next.push({
            source: path.source,
            priority,
            context,
            steps: [...path.steps, step.id],
            seen: new Set([...path.seen, key]),
          })
        }
      // At the first matching depth, the shared resolver compares specificity and then explicit priority.
      const found = resolveContext(next, request.context)
      if (found.status === "exact") {
        const { source, context, steps } = found.value
        return { status: "generatable", source, context, steps }
      }
      if (found.status === "ambiguous") {
        const keys = new Set(found.candidates.map(contextKey))
        return {
          status: "ambiguous",
          candidates: next
            .filter((p) => keys.has(contextKey(p.context)))
            .map((p) => variantId(p.source.id, p.source.context) + " via " + p.steps.join(" → "))
            .sort(),
        }
      }
      frontier = next
    }
    return cycles.size
      ? { status: "cycle", candidates: [...cycles].sort() }
      : { status: "unavailable", candidates: [] }
  }
  function plan(request: ResourceVariant): ResourcePlan {
    const result = direct(request)
    if (result.status !== "unavailable") return result
    const use = fallbacks.get(variantId(request.id, request.context))
    if (!use) return result
    const replacement = direct({ id: request.id, context: use })
    return "source" in replacement
      ? { ...replacement, status: "fallback", requestedContext: request.context }
      : replacement
  }
  function explain(request: ResourceVariant) {
    const result = plan(request)
    if (!("source" in result))
      return { ...result, requestedContext: request.context, dependencies: [] }
    const profile = selectBuildProfile(
      project.buildProfiles ?? [],
      request.id.split(":")[0]!,
      result.context,
    )
    const chain = result.steps.map((id) => steps.get(id)!)
    const dependencies = [
      ...new Set([
        result.source.source,
        ...chain.flatMap((step) => step.inputs ?? []),
        ...(profile?.inputs ?? []),
      ]),
    ].sort()
    return {
      ...result,
      requestedContext: request.context,
      effectiveContext: result.context,
      dependencies,
      matchedVariant: variantId(request.id, result.source.context),
      transformations: chain.map(({ id, version }) => ({ id, version })),
      ...(profile && { buildProfile: { id: profile.id, version: profile.version } }),
    }
  }
  return { plan, explain }
}

export interface MaterializedResource {
  files?: { path: string; text: string }[]
  generation?: { plan: DerivationPlan; checks: { id: string; version: string }[] }
  priority?: number
  fallback?: { requestedContext: Context; effectiveContext: Context }
  source: string
  text: string
  context: Context
  provenance: Provenance[]
  steps: { id: string; version: string }[]
}

export interface DerivationPlan {
  schemaVersion: 1
  provider: string
  requested: ResourceVariant
  path: ResourcePlan
  buildProfile?: { id: string; version: string }
  generation: GenerationPlan
  validation?: { id: string; version: string }
  steps: { id: string; version: string; validator?: string }[]
}
export type DerivationRun =
  | { status: "materialized"; plan: DerivationPlan; output: MaterializedResource }
  | {
      status: "failed" | "cancelled" | "stale"
      plan: DerivationPlan
      diagnostics: { code: string; message: string; source?: string }[]
    }

/** Each host supplies revision identifiers, never its private configuration or credentials. */
export function createResourceRuntime(
  project: ResourceProject,
  generation?: SourceContext["generation"],
) {
  const resolver = createResourceResolver(project)
  const steps = new Map(project.steps.map((step) => [step.id, step]))
  const executor = generation?.executor ?? createGenerationExecutor()
  function run(
    plan: GenerationPlan,
    lineage: string,
    produce: (signal: AbortSignal) => Promise<GenerationOutputs["files"]>,
    signal?: AbortSignal,
  ) {
    return executor.run(
      "files",
      {
        ...plan,
        generator: project.id + "/" + plan.generator,
        revision: {
          ...plan.revision,
          configuration: canonicalJson([
            plan.revision.configuration,
            generation?.revision,
            lineage,
          ]),
        },
      },
      generation?.authority,
      produce,
      signal,
    )
  }
  async function prepare(request: ResourceVariant, read: ReadSource) {
    const path = resolver.plan(request)
    const chain = "source" in path ? path.steps.map((id) => steps.get(id)!) : []
    const explanation = resolver.explain(request)
    const validation =
      "source" in path &&
      project.validation &&
      matchesCondition(project.validation.when ?? {}, path.context)
        ? project.validation
        : undefined
    const dependencies = [
      ...new Set([...explanation.dependencies, ...(validation?.inputs ?? [])]),
    ].sort()
    const captured = new Map(
      await Promise.all(dependencies.map(async (source) => [source, await read(source)] as const)),
    )
    const lineage = chain.map((step) => ({
      id: step.id,
      version: step.version,
      ...(step.validatorVersion && { validator: step.validatorVersion }),
    }))
    const generation: GenerationPlan = {
      generator: project.id,
      revision: project.revision ?? { implementation: "1" },
      inputs: [...captured].map(([source, input]) => ({ source, revision: input.revision })),
      target: request as unknown as JsonValue,
    }
    const plan: DerivationPlan = {
      schemaVersion: 1,
      provider: project.id,
      requested: request,
      path,
      generation,
      steps: lineage,
      ...(validation && { validation: { id: validation.id, version: validation.version } }),
      ...("buildProfile" in explanation &&
        explanation.buildProfile && { buildProfile: explanation.buildProfile }),
    }
    return { plan: structuredClone(plan), captured, chain, validation }
  }
  function plan(request: ResourceVariant): ResourcePlan
  function plan(request: ResourceVariant, read: ReadSource): Promise<DerivationPlan>
  function plan(request: ResourceVariant, read?: ReadSource) {
    return read ? prepare(request, read).then((value) => value.plan) : resolver.plan(request)
  }
  async function materialize(
    requestOrPlan: ResourceVariant | DerivationPlan,
    read: ReadSource,
    signal?: AbortSignal,
  ): Promise<MaterializedResource> {
    signal?.throwIfAborted()
    const reviewed = "schemaVersion" in requestOrPlan ? requestOrPlan : undefined
    const request = "requested" in requestOrPlan ? requestOrPlan.requested : requestOrPlan
    const { plan: current, captured, chain, validation } = await prepare(request, read)
    signal?.throwIfAborted()
    if (reviewed && canonicalJson(current) !== canonicalJson(reviewed))
      throw new DocsError(
        "DOCS_DERIVATION_STALE",
        "The reviewed resource inputs, target or generation contract changed.",
        { source: request.id },
      )
    const result = current.path
    if (!("source" in result))
      throw problem(
        request.id,
        "Resource resolution is " + result.status + ". " + result.candidates.join(", "),
      )
    const source = result.source
    const provenance = [...captured].map(([source, input]) => ({
      source,
      revision: input.revision,
      ...(input.git && { git: input.git }),
    }))
    const initial = captured.get(source.source)!
    let revision = canonicalJson([
      source,
      initial.revision,
      initial.git ?? null,
      project.revision ?? {},
    ])
    let context = source.context
    let outputFiles: { path: string; text: string }[] = []
    let text = initial.text
    for (const step of chain) {
      context = { ...context, ...step.to }
      const paths = [...(step.inputs ?? [])].sort()
      const inputText = text,
        target = { id: request.id, context: { ...context } }
      const stepPlan: GenerationPlan = {
        generator: step.id,
        revision: { implementation: step.version, validator: step.validatorVersion },
        inputs: paths.map((source) => ({ source, revision: captured.get(source)!.revision })),
        target,
      }
      revision += generationKey(stepPlan)
      const generated = await run(
        stepPlan,
        revision,
        async (sharedSignal) => {
          const files = new Map(outputFiles.map((file) => [file.path, file.text]))
          const execution = {
            resource: target,
            signal: sharedSignal,
            files,
            inputs: new Map(paths.map((path) => [path, captured.get(path)!.text])),
          }
          if (step.supports && !(await step.supports(inputText, execution)))
            throw problem(step.id, "Resource does not meet the transformer preconditions.")
          let output: string
          try {
            output = await step.transform(inputText, {
              ...execution,
              stage(path, value) {
                if (!isSourceAssetPath(path) || typeof value !== "string" || files.has(path))
                  throw problem(step.id, "Invalid or duplicate staged file " + path)
                files.set(path, value)
              },
            })
          } catch (error) {
            throw problem(step.id, error instanceof Error ? error.message : String(error))
          }
          sharedSignal.throwIfAborted()
          if (typeof output !== "string")
            throw problem(step.id, "A text transformer must return text.")
          try {
            await step.validate?.(output, execution)
          } catch (error) {
            throw problem(step.id, error instanceof Error ? error.message : String(error))
          }
          return {
            text: output,
            files: [...files]
              .map(([path, text]) => ({ path, text }))
              .sort((a, b) => a.path.localeCompare(b.path)),
          }
        },
        signal,
      )
      text = generated.text
      outputFiles = generated.files
    }
    if (validation) {
      const candidate = text
      const key = canonicalJson([
        "target",
        revision,
        current.generation,
        current.steps,
        current.validation,
      ])
      await run(
        { ...current.generation, generator: "validation/" + validation.id },
        key,
        async (sharedSignal) => {
          try {
            await validation.validate(candidate, {
              resource: { id: request.id, context },
              signal: sharedSignal,
              files: new Map(outputFiles.map((file) => [file.path, file.text])),
              inputs: new Map(
                (validation.inputs ?? []).map((path) => [path, captured.get(path)!.text]),
              ),
            })
          } catch (error) {
            throw problem(validation.id, error instanceof Error ? error.message : String(error))
          }
          return { text: candidate, files: outputFiles }
        },
        signal,
      )
    }
    signal?.throwIfAborted()
    const checks = chain
      .filter((step) => step.validate)
      .map((step) => ({ id: step.id, version: step.validatorVersion ?? step.version }))
    if (validation) checks.push({ id: validation.id, version: validation.version })
    return {
      text,
      ...(outputFiles.length && { files: outputFiles }),
      context: { ...context },
      provenance,
      steps: current.steps,
      source: source.source,
      ...((project.revision || project.validation) && { generation: { plan: current, checks } }),
      ...(source.priority && { priority: source.priority }),
      ...(result.status === "fallback" && {
        fallback: { requestedContext: request.context, effectiveContext: context },
      }),
    }
  }
  async function execute(
    plan: DerivationPlan,
    read: ReadSource,
    signal?: AbortSignal,
  ): Promise<DerivationRun> {
    try {
      return { status: "materialized", plan, output: await materialize(plan, read, signal) }
    } catch (error) {
      const cancelled = signal?.aborted
      const code = cancelled
        ? "DOCS_DERIVATION_CANCELLED"
        : error instanceof DocsError
          ? error.code
          : "DOCS_DERIVATION_FAILED"
      return {
        status: cancelled ? "cancelled" : code === "DOCS_DERIVATION_STALE" ? "stale" : "failed",
        plan,
        diagnostics: [
          {
            code,
            message: error instanceof Error ? error.message : String(error),
            source: error instanceof DocsError ? error.location?.source : plan.requested.id,
          },
        ],
      }
    }
  }
  async function validate(
    reviewed: DerivationPlan,
    output: MaterializedResource,
    read: ReadSource,
    signal?: AbortSignal,
  ) {
    const checks: { id: string; version: string }[] = []
    try {
      signal?.throwIfAborted()
      const { plan: current, captured, chain, validation } = await prepare(reviewed.requested, read)
      if (canonicalJson(current) !== canonicalJson(reviewed))
        throw new DocsError("DOCS_DERIVATION_STALE", "The validation plan is stale.", {
          source: reviewed.requested.id,
        })
      const path = current.path
      if (
        !("source" in path) ||
        typeof output.text !== "string" ||
        output.source !== path.source.source ||
        canonicalJson(output.context) !==
          canonicalJson(
            chain.reduce((context, step) => ({ ...context, ...step.to }), path.source.context),
          ) ||
        canonicalJson(output.steps) !== canonicalJson(current.steps) ||
        canonicalJson(output.provenance?.map(({ source, revision }) => ({ source, revision }))) !==
          canonicalJson(current.generation.inputs)
      )
        throw problem(
          reviewed.requested.id,
          "Output does not match the planned source, effective target, inputs or steps.",
        )
      const files = new Map<string, string>()
      for (const file of output.files ?? []) {
        if (!isSourceAssetPath(file.path) || typeof file.text !== "string" || files.has(file.path))
          throw problem(reviewed.requested.id, "Invalid staged file.")
        files.set(file.path, file.text)
      }
      checks.push({ id: "resource-output", version: "1" })
      const last = chain.at(-1)
      for (const contract of [
        last?.validate && {
          id: last.id,
          version: last.validatorVersion ?? last.version,
          inputs: last.inputs,
          validate: last.validate,
        },
        validation,
      ]) {
        if (!contract) continue
        signal?.throwIfAborted()
        try {
          await contract.validate(output.text, {
            resource: { id: reviewed.requested.id, context: output.context },
            signal,
            files,
            inputs: new Map(
              (contract.inputs ?? []).map((source) => [source, captured.get(source)!.text]),
            ),
          })
        } catch (error) {
          throw problem(contract.id, error instanceof Error ? error.message : String(error))
        }
        checks.push({ id: contract.id, version: contract.version })
      }
      signal?.throwIfAborted()
      return { status: "valid" as const, plan: reviewed, checks, diagnostics: [] }
    } catch (error) {
      const code = signal?.aborted
        ? "DOCS_DERIVATION_CANCELLED"
        : error instanceof DocsError
          ? error.code
          : "DOCS_DERIVATION_FAILED"
      return {
        status: signal?.aborted
          ? ("cancelled" as const)
          : code === "DOCS_DERIVATION_STALE"
            ? ("stale" as const)
            : ("invalid" as const),
        plan: reviewed,
        checks,
        diagnostics: [
          {
            code,
            message: error instanceof Error ? error.message : String(error),
            source: error instanceof DocsError ? error.location?.source : reviewed.requested.id,
          },
        ],
      }
    }
  }
  return {
    plan,
    explain: resolver.explain,
    materialize,
    execute,
    validate,
    stats: () => executor.stats("files"),
  }
}

export interface ResourcePublisher extends SourceInstance<never> {
  resources: ResourceProject
}

export function resourceSource(project: ResourceProject): ResourcePublisher {
  return {
    ...defineSource<never>({
      sourceId: project.id,
      async load(context) {
        const { discover = [], ...definition } = project
        const results = await Promise.all(discover.map((discovery) => discovery(context)))
        const sources = [...project.sources, ...results.flat()].sort((a, b) =>
          canonicalJson(a).localeCompare(canonicalJson(b)),
        )
        return materializeResources({ ...definition, sources }, context)
      },
    }),
    resources: project,
  }
}

async function materializeResources(project: ResourceProject, context: SourceContext) {
  const { read, signal } = context
  const runtime = createResourceRuntime(project, context.generation)
  const requests = new Map<string, ResourceVariant>()
  for (const item of [...project.sources, ...project.targets])
    requests.set(variantId(item.id, item.context), item)
  const data = project.data
    ? await readDimensionData(
        context,
        project.data.path,
        project.data.schema,
        undefined,
        [...requests.values()].map(({ context }) => context),
      )
    : []
  const resourceIds = new Set([...requests.values()].map(({ id }) => id))
  for (const variant of data)
    for (const id of Object.keys(variant.data))
      if (!resourceIds.has(id))
        throw new DocsError("DOCS_DATA_INVALID", "No resource matches " + id + ".", {
          source: variant.source,
        })
  const profiles = project.buildProfiles ?? []
  const profileIDs = new Set<string>()
  for (const profile of profiles) {
    if (profile.priority !== undefined && !Number.isSafeInteger(profile.priority))
      throw problem(profile.id, "Build profile priority must be a safe integer.")
    if (
      !/^[a-z0-9][a-z0-9._-]*$/i.test(project.id) ||
      !/^[a-z0-9][a-z0-9._-]*$/i.test(profile.id) ||
      !profile.version ||
      profileIDs.has(profile.id)
    )
      throw problem(
        profile.id,
        "Build profiles need a unique path-safe ID, a version and a path-safe provider ID.",
      )
    profileIDs.add(profile.id)
  }
  const entities: EntityInput[] = []
  const groups = new Map<BuildProfile, BuildInput[]>()
  const published = new Set<string>()
  for (const request of requests.values()) {
    const {
      source,
      context,
      text,
      steps,
      provenance: upstream,
      priority,
      generation,
      files,
    } = await runtime.materialize(request, read, signal)
    const key = variantId(request.id, context)
    if (published.has(key)) continue
    published.add(key)
    const kind = request.id.split(":")[0]!
    const edition = resolveContext(
      data.filter((variant) => Object.hasOwn(variant.data, request.id)),
      context,
    )
    if (edition.status === "ambiguous")
      throw new DocsError(
        "DOCS_DATA_CONFLICT",
        "Multiple metadata variants match " + request.id + ".",
        {
          source: project.data?.path,
        },
      )
    const metadata = edition.status === "exact" ? edition.value.data[request.id] : undefined
    const provenance =
      edition.status === "exact" ? [...upstream, ...edition.value.provenance] : upstream
    const profile = selectBuildProfile(profiles, kind, context)
    if (profile) {
      const group = groups.get(profile) ?? []
      group.push({ key, context, text, files, file: source, source: provenance, metadata })
      groups.set(profile, group)
    }
    entities.push({
      id: request.id,
      type: kind,
      context,
      ...(priority && { priority }),
      data: {
        text,
        steps,
        ...(files && { files }),
        ...(generation && { generation }),
        ...(metadata && { metadata }),
      },
      provenance,
    })
  }
  const { assets, bundles } = await buildResourceGroups(project.id, groups, read)
  for (const entity of entities) {
    const bundle = bundles.get(variantId(entity.id, entity.context))
    if (bundle) {
      entity.data = {
        ...(entity.data as { text: string; steps: MaterializedResource["steps"] }),
        bundle,
      }
      entity.provenance = [...entity.provenance, ...bundle.environment]
    }
  }
  return { facts: entities, assets }
}
