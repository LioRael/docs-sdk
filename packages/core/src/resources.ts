export { defineBuildProfile, type BuildProfile, type BuildEntry, type BuildInput, type ResourceBundle } from "./resource-build.js"
import { buildResourceGroups, selectBuildProfile, type BuildProfile, type BuildInput } from "./resource-build.js"
import { createGenerationCache } from "./generation.js"
import { validateContext, type ContextPolicy } from "@docs-sdk-dev/reader"
import { canonicalJson, contextKey, isEntityId, resolveContext, variantId, type Context, type EntityInput } from "./semantic.js"
import { DocsError, type Provenance, type ReadSource } from "./model.js"
export { discover, type ResourceDiscovery } from "./resource-discovery.js"
import type { ResourceDiscovery } from "./resource-discovery.js"
import type { ContentProvider } from "./providers.js"

export interface ResourceVariant { id: string; context: Context }
export interface ResourceSource extends ResourceVariant { source: string; priority?: number }
export interface ResourceStep {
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
  transform(text: string, execution: ResourceExecution): string | Promise<string>
  validate?(text: string, execution: ResourceExecution): void | Promise<void>
}
export interface ResourceExecution {
  resource: ResourceVariant
  inputs: ReadonlyMap<string, string>
  signal?: AbortSignal
}
export interface ResourceProject {
  id: string
  buildProfiles?: readonly BuildProfile[]
  policy?: ContextPolicy
  discover?: readonly ResourceDiscovery[]
  sources: readonly ResourceSource[]
  steps: readonly ResourceStep[]
  /** Only these requests are materialized by the publication provider. */
  fallbacks?: readonly { id: string; requested: Context; use: Context }[]
  targets: readonly ResourceVariant[]
}
export type ResourcePlan =
  | { status: "authored" | "generatable"; source: ResourceSource; steps: string[]; context: Context }
  | { status: "fallback"; requestedContext: Context; source: ResourceSource; steps: string[]; context: Context }
  | { status: "unavailable" | "cycle" | "ambiguous" | "incompatible"; candidates: string[] }

function problem(source: string, message: string) {
  return new DocsError("DOCS_RESOURCE_INVALID", message, { source })
}
function matches(constraint: Context, context: Context) {
  return Object.entries(constraint).every(([key, value]) => Object.hasOwn(context, key) && context[key] === value)
}

/** All planning reads declarative descriptors only. Executable steps run on the producer. */
export function createResourceResolver(project: ResourceProject) {
  const names = new Set<string>()
  const steps = new Map<string, ResourceStep>()
  for (const source of project.sources) {
    const name = variantId(source.id, source.context)
    if (source.priority !== undefined && !Number.isSafeInteger(source.priority)) throw problem(name, "Resource priority must be a safe integer.")
    if (!isEntityId(source.id) || !source.source || names.has(name)) throw problem(name, "Expected a unique, file-backed resource variant.")
    names.add(name)
  }
  for (const step of project.steps) {
    if (step.priority !== undefined && !Number.isSafeInteger(step.priority)) throw problem(step.id, "Transformer priority must be a safe integer.")
    if (!step.id || steps.has(step.id) || !step.version || !step.kind || !Object.keys(step.to).length)
      throw problem(step.id, "Expected a unique transformer ID, version, resource kind and target selector.")
    steps.set(step.id, step)
  }
  const fallbacks = new Map<string, Context>()
  for (const rule of project.fallbacks ?? []) {
    const key = variantId(rule.id, rule.requested)
    if (!isEntityId(rule.id) || fallbacks.has(key) || contextKey(rule.requested) === contextKey(rule.use))
      throw problem(key, "Expected a distinct resource fallback with a different destination.")
    fallbacks.set(key, rule.use)
  }
  function direct(request: ResourceVariant): ResourcePlan {
    if (project.policy) {
      const validation = validateContext(project.policy, request.context)
      if (!validation.valid) return { status: "incompatible", candidates: validation.reasons.map(item => item.key + "=" + item.value + " (" + item.reason + ")").sort() }
    }
    const sources = project.sources.filter(s => s.id === request.id)
    const authored = resolveContext(sources, request.context)
    if (authored.status === "exact") return { status: "authored", source: authored.value, steps: [], context: authored.value.context }
    if (authored.status === "ambiguous") return { status: "ambiguous", candidates: authored.candidates.map(contextKey).sort() }
    type Path = { priority?: number; source: ResourceSource; context: Context; steps: string[]; seen: Set<string> }
    let frontier: Path[] = sources.map(source => ({ source, priority: source.priority, context: source.context, steps: [], seen: new Set([contextKey(source.context)]) }))
    const visited = new Map<string, number>()
    const cycles = new Set<string>()
    let budget = 4096
    while (frontier.length) {
      const next: Path[] = []
      for (const path of frontier) for (const step of steps.values()) {
        if (!request.id.startsWith(step.kind + ":") || !matches(step.from, path.context)) continue
        const context = { ...path.context, ...step.to }
        if (project.policy && !validateContext(project.policy, context).valid) continue
        const key = contextKey(context)
        if (key === contextKey(path.context)) continue
        if (path.seen.has(key)) { cycles.add(step.id); continue }
        if ((visited.get(key) ?? Infinity) < path.steps.length + 1) continue
        if (--budget < 0) throw problem(request.id, "Derivation planning exceeded its path budget. Narrow the applicable transformations.")
        visited.set(key, path.steps.length + 1)
        const priority = (path.priority ?? 0) + (step.priority ?? 0)
        if (!Number.isSafeInteger(priority)) throw problem(step.id, "Derivation priorities exceed the safe integer range.")
        next.push({ source: path.source, priority, context, steps: [...path.steps, step.id], seen: new Set([...path.seen, key]) })
      }
      // At the first matching depth, the shared resolver compares specificity and then explicit priority.
      const found = resolveContext(next, request.context)
      if (found.status === "exact") {
        const { source, context, steps } = found.value
        return { status: "generatable", source, context, steps }
      }
      if (found.status === "ambiguous") {
        const keys = new Set(found.candidates.map(contextKey))
        return { status: "ambiguous", candidates: next.filter(p => keys.has(contextKey(p.context)))
          .map(p => variantId(p.source.id, p.source.context) + " via " + p.steps.join(" → ")).sort() }
      }
      frontier = next
    }
    return cycles.size ? { status: "cycle", candidates: [...cycles].sort() } : { status: "unavailable", candidates: [] }
  }
  function plan(request: ResourceVariant): ResourcePlan {
    const result = direct(request)
    if (result.status !== "unavailable") return result
    const use = fallbacks.get(variantId(request.id, request.context))
    if (!use) return result
    const replacement = direct({ id: request.id, context: use })
    return "source" in replacement ? { ...replacement, status: "fallback", requestedContext: request.context } : replacement
  }
  function explain(request: ResourceVariant) {
    const result = plan(request)
    if (!("source" in result)) return { ...result, requestedContext: request.context, dependencies: [] }
    const profile = selectBuildProfile(project.buildProfiles ?? [], request.id.split(":")[0]!, result.context)
    const chain = result.steps.map(id => steps.get(id)!)
    const dependencies = [...new Set([result.source.source, ...chain.flatMap(step => step.inputs ?? []), ...profile?.inputs ?? []])].sort()
    return { ...result, requestedContext: request.context, effectiveContext: result.context, dependencies,
      matchedVariant: variantId(request.id, result.source.context), transformations: chain.map(({ id, version }) => ({ id, version })),
      ...(profile && { buildProfile: { id: profile.id, version: profile.version } }) }
  }
  return { plan, explain }
}

export interface MaterializedResource {
  priority?: number
  fallback?: { requestedContext: Context; effectiveContext: Context }
  source: string
  text: string
  context: Context
  provenance: Provenance[]
  steps: { id: string; version: string }[]
}

/** The host owns this runtime and its cache; use a fresh runtime when changing configuration or trust scope. */
export function createResourceRuntime(project: ResourceProject) {
  const { plan, explain } = createResourceResolver(project)
  const steps = new Map(project.steps.map(step => [step.id, step]))
  const cache = createGenerationCache<string>()
  async function materialize(request: ResourceVariant, read: ReadSource, signal?: AbortSignal): Promise<MaterializedResource> {
    signal?.throwIfAborted()
    const result = plan(request)
    if (!("source" in result)) throw problem(request.id, "Resource resolution is " + result.status + ". " + result.candidates.join(", "))
    const source = result.source
    const chain = result.steps.map(id => steps.get(id)!)
    const inputs = [...new Set([result.source.source, ...chain.flatMap(step => step.inputs ?? [])])].sort()
    const captured = new Map(await Promise.all(inputs.map(async path => [path, await read(path)] as const)))
    const provenance = [...captured].map(([source, input]) => ({ source, revision: input.revision, ...(input.git && { git: input.git }) }))
    const lineage = chain.map(({ id, version }) => ({ id, version }))
    const initial = captured.get(source.source)!
    let revision = canonicalJson([source, initial.revision, initial.git ?? null])
    let context = source.context
    let text = initial.text
    for (const step of chain) {
      signal?.throwIfAborted()
      context = { ...context, ...step.to }
      const paths = [...step.inputs ?? []].sort()
      const execution = { resource: { id: request.id, context: { ...context } }, signal,
        inputs: new Map(paths.map(path => [path, captured.get(path)!.text])) }
      const inputText = text
      const generate = async () => {
        if (step.supports && !await step.supports(inputText, execution)) throw problem(step.id, "Resource does not meet the transformer preconditions.")
        const output = await step.transform(inputText, execution)
        if (typeof output !== "string") throw problem(step.id, "A text transformer must return text.")
        await step.validate?.(output, execution)
        return output
      }
      revision += canonicalJson([step.id, step.version, context, paths.map(path => [path, captured.get(path)!.revision])])
      text = signal ? await generate() : await cache.run(revision, generate)
    }
    signal?.throwIfAborted()
    return { text, context: { ...context }, provenance, steps: lineage, source: source.source, ...(source.priority && { priority: source.priority }),
      ...(result.status === "fallback" && { fallback: { requestedContext: request.context, effectiveContext: context } }) }
  }
  return { plan, explain, materialize }
}

/** Publish authored and explicitly requested variants through the normal provider, provenance and Reader paths. */
export interface ResourceProvider extends ContentProvider { resources: ResourceProject }
export function resourceProvider(project: ResourceProject): ResourceProvider {
  if (project.discover?.length) return {
    resources: project, id: project.id, revision: "discovery",
    async prepare(snapshot) {
      const { discover = [], ...definition } = project
      const results = await Promise.all(discover.map(discovery => discovery(snapshot)))
      const sources = [...project.sources, ...results.flat()].sort((a, b) => canonicalJson(a).localeCompare(canonicalJson(b)))
      return resourceProvider({ ...definition, sources })
    },
    collect() { throw problem(project.id, "Discover the provider's inputs before materialization.") },
  }
  const runtime = createResourceRuntime(project)
  const requests = new Map<string, ResourceVariant>()
  for (const item of [...project.sources, ...project.targets]) requests.set(variantId(item.id, item.context), item)
  const inputs = new Set<string>()
  const profiles = project.buildProfiles ?? []
  const profileIDs = new Set<string>()
  for (const profile of profiles) {
    if (profile.priority !== undefined && !Number.isSafeInteger(profile.priority)) throw problem(profile.id, "Build profile priority must be a safe integer.")
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(project.id) || !/^[a-z0-9][a-z0-9._-]*$/i.test(profile.id) || !profile.version || profileIDs.has(profile.id))
      throw problem(profile.id, "Build profiles need a unique path-safe ID, a version and a path-safe provider ID.")
    profileIDs.add(profile.id)
  }
  for (const target of requests.values()) {
    for (const path of runtime.explain(target).dependencies) inputs.add(path)
  }
  return { resources: project, id: project.id, revision: canonicalJson([profiles.map(({ build, ...metadata }) => metadata), project.policy ?? null, project.sources, project.targets, project.fallbacks ?? [], project.steps.map(({ transform, validate, supports, ...spec }) => spec)]),
    inputs: [...inputs].sort(), declaration: { outputs: profiles.length ? ["entities", "assets"] : ["entities"] },
    async collect(read) {
      const entities: EntityInput[] = []
      const groups = new Map<BuildProfile, BuildInput[]>()
      const published = new Set<string>()
      for (const request of requests.values()) {
        const { source, context, text, steps, provenance, priority } = await runtime.materialize(request, read)
        const key = variantId(request.id, context)
        if (published.has(key)) continue
        published.add(key)
        const kind = request.id.split(":")[0]!
        const profile = selectBuildProfile(profiles, kind, context)
        if (profile) {
          const group = groups.get(profile) ?? []
          group.push({ key, context, text, file: source, source: provenance })
          groups.set(profile, group)
        }
        entities.push({ id: request.id, type: kind, context, ...(priority && { priority }), data: { text, steps }, provenance })
      }
      const { assets, bundles } = await buildResourceGroups(project.id, groups, read)
      for (const entity of entities) {
        const bundle = bundles.get(variantId(entity.id, entity.context))
        if (bundle) {
          entity.data = { ...(entity.data as { text: string; steps: MaterializedResource["steps"] }), bundle }
          entity.provenance = [...entity.provenance, ...bundle.environment]
        }
      }
      return { recordFactRevisions: true, entities, assets }
    } }
}
