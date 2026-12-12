import {
  conditionReferences,
  documentApplies,
  matchesCondition,
  ownContextValue,
  remainingCondition,
  type Condition,
} from "./condition.js"
import { createContextStore } from "./context-store.js"
import {
  createPersistenceRuntime,
  type ContextPersistenceBinding,
  type PersistenceRuntime,
} from "./persistence.js"
import {
  defineDimensions,
  dimensionValueIds,
  contextRestrictions,
  projectionCondition,
  validatePublishedDimensions,
  type Dimension,
  type DimensionDefinitions,
  type ContextPolicy,
} from "./dimensions.js"
import { DocsError, type Identity } from "./model.js"
import { canonicalJson, resolveContext, type Context, type Resolution } from "./semantic.js"

export type DimensionOwner =
  | { kind: "project" }
  | { kind: "scope"; scope: string }
  | { kind: "document"; scope: string; id: string }
export interface DimensionDeclaration {
  owner: DimensionOwner
  definitions: DimensionDefinitions
  source: string
}
export interface RegisteredDimension extends Dimension {
  id: string
  name: string
  owner: DimensionOwner
  kind: "edition" | "preference"
  values: readonly string[]
  valueConditions?: Readonly<Record<string, Condition>>
  dependencies?: readonly string[]
  sources: readonly string[]
}
interface Edition {
  availability?: Context
  when?: Condition
  identity: Identity & { dimensions: Context }
  route: string
}
export interface PublishedDimensionPolicy extends Pick<
  ContextPolicy,
  "profiles" | "compatibility"
> {
  order: readonly string[]
  axes: DimensionDefinitions
  defaultLocale?: string
  defaultVersion?: string
  locales?: readonly string[]
  fallbackToDefaultLocale?: boolean
  entry?: string
}
export interface DimensionPublication<D extends Edition> {
  documents: readonly D[]
  dimensionDeclarations?: readonly DimensionDeclaration[]
  dimensionPolicy?: PublishedDimensionPolicy
  dimensionPlacements?: Readonly<Record<string, Context>>
  dimensionGraph?: readonly RegisteredDimension[]
}

function ownerId(owner: DimensionOwner) {
  if (owner.kind === "project") return "project"
  return owner.kind === "scope" ? "scope:" + encodeURIComponent(owner.scope) : docKey(owner)
}
function docKey(identity: Identity) {
  return "document:" + encodeURIComponent(identity.scope) + "/" + encodeURIComponent(identity.id)
}
function invalid(field: string, message: string): never {
  throw new DocsError("DOCS_DIMENSION_CONFLICT", message, { field })
}
function scopeKeys(scope: string) {
  const keys: string[] = []
  do {
    keys.push("scope:" + encodeURIComponent(scope))
    scope = scope.substring(0, scope.lastIndexOf("/"))
  } while (scope)
  return keys
}
function owners(identity: Identity) {
  return ["project", ...scopeKeys(identity.scope), docKey(identity)]
}

/** Select the most specific compatible published selector. Incomparable matches stay ambiguous. */
export function resolveDocumentContext<D extends { identity: { dimensions: Context } }>(
  editions: readonly D[],
  requested: Context,
): Resolution<D> {
  const result = resolveContext(
    editions.map((document) => ({ context: document.identity.dimensions, document })),
    requested,
  )
  return result.status === "exact" ? { status: "exact", value: result.value.document } : result
}

function buildDimensionRegistry<D extends Edition>(
  documents: readonly D[],
  declarations: readonly DimensionDeclaration[],
  policy: PublishedDimensionPolicy | undefined,
  validate?: (definitions: DimensionDefinitions) => unknown,
) {
  const byOwner = new Map<string, Map<string, RegisteredDimension>>()
  const declared = new Map<string, string>()
  const discovered = new Map<string, Set<string>>()
  let localeKey = "locale"
  function add(owner: DimensionOwner, name: string, axis: Dimension, source: string) {
    const ownerKey = ownerId(owner)
    if (ownerKey === "project" && axis.role === "locale") localeKey = name
    let map = byOwner.get(ownerKey)
    if (!map) byOwner.set(ownerKey, (map = new Map()))
    const id = ownerKey + ":" + name
    const normalized = { ...axis, kind: axis.kind ?? ("edition" as const) }
    const signature = canonicalJson(normalized)
    const previous = map.get(name)
    if (previous) {
      if (declared.get(id) !== signature)
        invalid(
          id,
          "Conflicting dimension declarations in " +
            [...previous.sources, source].sort().join(", "),
        )
      if (!previous.sources.includes(source))
        previous.sources = [...previous.sources, source].sort()
      return previous
    }
    const definition: RegisteredDimension = {
      ...normalized,
      owner,
      id,
      name,
      values: dimensionValueIds(axis.values ?? []),
      ...(axis.values?.some((value) => typeof value !== "string" && value.when !== undefined) && {
        valueConditions: Object.fromEntries(
          axis.values.flatMap((value) =>
            typeof value !== "string" && value.when !== undefined ? [[value.id, value.when]] : [],
          ),
        ),
      }),
      sources: [source],
    }
    declared.set(id, signature)
    if (!axis.values)
      discovered.set(
        id,
        new Set(
          [axis.default, axis.fallback, ...(axis.defaults ?? []).map((rule) => rule.value)].filter(
            (v): v is string => v !== undefined,
          ),
        ),
      )
    map.set(name, definition)
    return definition
  }

  for (const { owner, definitions, source } of declarations) {
    validate?.(definitions)
    for (const [name, axis] of Object.entries(definitions)) add(owner, name, axis, source)
  }
  const project = byOwner.get("project")
  for (const [name, axis] of Object.entries(policy?.axes ?? {})) {
    const existing = project?.get(name)
    if (!existing) add({ kind: "project" }, name, axis, "editions.axes")
    else if (declared.get(existing.id) !== canonicalJson({ ...axis, kind: axis.kind ?? "edition" }))
      invalid(existing.id, "Edition policy conflicts with project dimensions.")
  }
  for (const [name, def, values, fallback] of [
    [
      localeKey,
      policy?.defaultLocale,
      policy?.locales,
      policy?.fallbackToDefaultLocale ? policy.defaultLocale : undefined,
    ],
    ["version", policy?.defaultVersion],
  ] as const) {
    const axis = byOwner.get("project")?.get(name)
    if (axis?.kind === "edition" && def !== undefined && axis.default === undefined) {
      const values = discovered.get(axis.id)
      if (values) values.add(def)
      else if (!axis.values.includes(def))
        throw new DocsError("DOCS_PROJECT_INVALID", "Default edition is not offered.", {
          field: axis.id,
        })
      axis.default = def
    }
    if ((def || values) && !axis)
      add({ kind: "project" }, name, { default: def, values, fallback }, "editions")
  }
  for (const map of byOwner.values())
    for (const axis of map.values()) {
      const parent =
        (axis.owner.kind !== "project" && byOwner.get("project")?.get(axis.name)) ||
        (axis.owner.kind === "document" &&
          byOwner.get(ownerId({ kind: "scope", scope: axis.owner.scope }))?.get(axis.name))
      if (parent) invalid(axis.id, "Dimension shadows inherited " + parent.id)
    }

  for (const { identity } of documents) {
    const lineage = owners(identity).map((owner) => byOwner.get(owner))
    for (const [name, value] of Object.entries(identity.dimensions)) {
      const axis =
        lineage.find((map) => map?.has(name))?.get(name) ??
        add(
          { kind: "document", scope: identity.scope, id: identity.id },
          name,
          {},
          "edition identity",
        )
      if (axis.kind === "preference")
        invalid(axis.id, "A preference cannot be assigned in an edition identity.")
      const values = discovered.get(axis.id)
      if (values) values.add(value)
      else if (!axis.values.includes(value))
        throw new DocsError(
          "DOCS_PROJECT_INVALID",
          "Edition assigns an undeclared value: " + value,
          { field: axis.id },
        )
    }
  }
  for (const map of byOwner.values())
    for (const axis of map.values()) {
      const values = discovered.get(axis.id)
      if (values) axis.values = [...values].sort()
    }
  const axes = [...byOwner.values()].flatMap((map) => [...map.values()])
  const dependencies = new Map<RegisteredDimension, readonly RegisteredDimension[]>()
  const byName = new Set(axes.map((axis) => axis.name))
  for (const axis of axes) {
    const conditions = [
      axis.when,
      ...Object.values(axis.valueConditions ?? {}),
      ...(axis.defaults ?? []).map((rule) => rule.when),
    ]
    if (conditions.every((condition) => condition === undefined)) continue
    const fail = (message: string): never => {
      throw new DocsError("DOCS_DIMENSION_CONDITION_INVALID", message, {
        field: axis.id,
        source: axis.sources.join(", "),
      })
    }
    const accessible =
      axis.owner.kind === "project"
        ? ["project"]
        : axis.owner.kind === "scope"
          ? ["project", ...scopeKeys(axis.owner.scope)]
          : owners(axis.owner)
    const refs = new Set<RegisteredDimension>()
    for (const condition of conditions)
      conditionReferences(condition, fail, (name, values) => {
        const dependency = accessible.map((owner) => byOwner.get(owner)?.get(name)).find(Boolean)
        if (!dependency)
          return fail(
            byName.has(name)
              ? "Dimension " + name + " is outside this scope."
              : "Unknown dimension " + name + ".",
          )
        if (dependency === axis) return fail("A dimension cannot depend on itself.")
        for (const value of values)
          if (!dependency.values.includes(value))
            return fail("Unknown value " + value + " for dimension " + name + ".")
        refs.add(dependency)
      })
    axis.dependencies = [...refs].map(({ id }) => id)
    dependencies.set(axis, [...refs])
  }
  const ordered: RegisteredDimension[] = []
  const complete = new Set<RegisteredDimension>()
  const visiting = new Set<RegisteredDimension>()
  function visit(axis: RegisteredDimension) {
    if (complete.has(axis)) return
    if (visiting.has(axis))
      invalid(
        axis.id,
        "Dimension dependency cycle: " + [...visiting, axis].map(({ id }) => id).join(" → "),
      )
    visiting.add(axis)
    for (const dependency of dependencies.get(axis) ?? []) visit(dependency)
    visiting.delete(axis)
    complete.add(axis)
    ordered.push(axis)
  }
  for (const axis of axes) visit(axis)
  const registry = dimensionView(documents, ordered, policy, memoizeAxisResolution(dependencies))
  const policies = new WeakMap<RegisteredDimension[], ContextPolicy>()
  function policyFor(identity: Identity): ContextPolicy {
    const axes = registry.definitions(identity)
    let visiblePolicy = policies.get(axes)
    if (!visiblePolicy) {
      visiblePolicy = {
        profiles: policy?.profiles,
        compatibility: policy?.compatibility,
        dimensions: Object.fromEntries(axes.map((axis) => [axis.name, axis])),
      }
      policies.set(axes, visiblePolicy)
    }
    return visiblePolicy
  }
  const all = [...axes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { ...registry, policyFor, dependencies, all, graph: ordered }
}

function evaluateAxis(
  axis: RegisteredDimension,
  effective: Context,
  desired: string | undefined,
  saved: string | undefined,
): { choices: readonly string[]; selected?: string } | undefined {
  if (!matchesCondition(axis.when, effective)) return
  const conditions = axis.valueConditions
  const choices = conditions
    ? axis.values.filter(
        (value) =>
          !Object.hasOwn(conditions, value) || matchesCondition(conditions[value], effective),
      )
    : axis.values
  const valid = (value: string | undefined): value is string =>
    value !== undefined && (choices.includes(value) || (!axis.values.length && !conditions))
  const preferred =
    axis.defaults?.find(
      ({ value, when }) => choices.includes(value) && matchesCondition(when, effective),
    )?.value ?? axis.default
  const selected = valid(desired)
    ? desired
    : valid(saved)
      ? saved
      : valid(preferred)
        ? preferred
        : axis.kind === "preference" || axis.dependencies
          ? choices[0]
          : undefined
  return { choices, selected }
}

function memoizeAxisResolution(
  graph: ReadonlyMap<RegisteredDimension, readonly RegisteredDimension[]>,
) {
  const evaluations = new WeakMap<
    RegisteredDimension,
    {
      inputs: readonly (string | undefined)[]
      result: ReturnType<typeof evaluateAxis>
    }
  >()
  return (
    axis: RegisteredDimension,
    context: Context,
    desired: string | undefined,
    saved: string | undefined,
  ) => {
    const dependencies = graph.get(axis)
    if (!dependencies) return evaluateAxis(axis, context, desired, saved)
    const inputs = [
      desired,
      saved,
      ...dependencies.map(({ name }) => ownContextValue(context, name)),
    ]
    const cached = evaluations.get(axis)
    if (cached && inputs.every((value, index) => value === cached.inputs[index]))
      return cached.result
    const result = evaluateAxis(axis, context, desired, saved)
    evaluations.set(axis, { inputs, result })
    return result
  }
}

function dimensionView<D extends Edition>(
  documents: readonly D[],
  axes: readonly RegisteredDimension[],
  policy?: PublishedDimensionPolicy,
  evaluate: ReturnType<typeof memoizeAxisResolution> = evaluateAxis,
) {
  const byOwner = new Map<string, Map<string, RegisteredDimension>>()
  for (const axis of axes) {
    const key = ownerId(axis.owner)
    let map = byOwner.get(key)
    if (!map) byOwner.set(key, (map = new Map()))
    map.set(axis.name, axis)
  }
  const localeKey =
    axes.find(({ owner, role }) => owner.kind === "project" && role === "locale")?.name ?? "locale"
  const groups = new Map<string, D[]>()
  for (const page of documents) {
    const key = docKey(page.identity)
    const group = groups.get(key)
    if (group) group.push(page)
    else groups.set(key, [page])
  }
  const visible = new Map<string, RegisteredDimension[]>()
  const ranks = new Map(policy?.order.map((name, index) => [name, index]))
  const rank = (name: string) => ranks.get(name) ?? ranks.size
  function registryDefinitions(identity: Identity) {
    const key = docKey(identity)
    let axes = visible.get(key)
    if (!axes) {
      axes = owners(identity)
        .flatMap((owner) => [...(byOwner.get(owner)?.values() ?? [])])
        .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, "en"))
      if (groups.has(key) || byOwner.has(key) || key === "document:/") visible.set(key, axes)
    }
    return axes
  }
  const rankInGraph = new Map(axes.map((axis, index) => [axis, index]))
  const sequences = new WeakMap<RegisteredDimension[], readonly RegisteredDimension[]>()
  function resolve(
    identity: Identity,
    requested: Context,
    persisted: Context = {},
    fixed: Context = {},
    omitted?: ReadonlySet<string>,
  ): {
    effective: Context
    available: Record<string, readonly string[]>
    reasons: DimensionReason[]
  } {
    const definitions = registryDefinitions(identity)
    if (!definitions.length) return { effective: fixed, available: {}, reasons: [] }
    let sequence = sequences.get(definitions)
    if (!sequence) {
      sequence = [...definitions].sort((a, b) => rankInGraph.get(a)! - rankInGraph.get(b)!)
      sequences.set(definitions, sequence)
    }
    const effective: Record<string, string> = {}
    const available = Object.create(null) as Record<string, readonly string[]>
    const reasons: DimensionReason[] = []
    for (const axis of sequence) {
      const { name } = axis
      if (omitted?.has(name)) continue
      const desired = Object.hasOwn(fixed, name) ? fixed[name] : ownContextValue(requested, name)
      const saved = ownContextValue(persisted, name)
      const result = evaluate(axis, effective, desired, saved)
      if (!result) continue
      available[name] = result.choices
      if (result.selected !== undefined) effective[name] = result.selected
      if (
        desired !== undefined &&
        !result.choices.includes(desired) &&
        (axis.values.length || axis.valueConditions)
      )
        reasons.push({
          key: name,
          reason: axis.dependencies ? "conditional-value" : "value",
          requested: desired,
          resolved: result.selected,
        })
    }
    return { effective, available, reasons }
  }
  return {
    localeKey,
    definitions: registryDefinitions,
    resolve,
    editions: (identity: Identity): readonly D[] => groups.get(docKey(identity)) ?? [],
  }
}

/** Authoring ownership checks used before sealing a publication. */
function validateDimensionOwnership(registry: {
  localeKey: string
  all: readonly RegisteredDimension[]
}) {
  const { localeKey, all } = registry
  const declared = new Set(all.map((axis) => axis.id))
  for (const axis of all) {
    if (axis.owner.kind !== "project")
      for (const parent of scopeKeys(axis.owner.scope).slice(1)) {
        const inherited = parent + ":" + axis.name
        if (declared.has(inherited)) invalid(axis.id, "Dimension shadows inherited " + inherited)
      }
    if (axis.kind === "preference") continue
    if (axis.role === "locale" && axis.name !== "locale" && axis.owner.kind !== "project")
      invalid(axis.id, "A renamed locale dimension must be declared at project level.")
    if (
      localeKey !== "locale" &&
      (axis.name === "locale" || (axis.role === "locale" && axis.name !== localeKey))
    )
      invalid(axis.id, "Locale role conflicts with project:" + localeKey + ".")
  }
}

export function createDimensionRegistry<D extends Edition>(
  documents: readonly D[],
  declarations: readonly DimensionDeclaration[] = [],
  policy?: PublishedDimensionPolicy,
) {
  const registry = buildDimensionRegistry(documents, declarations, policy, defineDimensions)
  validateDimensionOwnership(registry)
  for (const page of documents) {
    if (!page.availability && !page.when) continue
    const definitions = registry.definitions(page.identity)
    for (const [name, value] of Object.entries(page.availability ?? {})) {
      const axis = definitions.find((axis) => axis.name === name)
      if (axis?.kind !== "preference" || !axis.values.includes(value))
        throw new DocsError(
          "DOCS_PAGE_AVAILABILITY_INVALID",
          "Expected a declared preference Dimension value.",
          { source: page.route, field: "availability." + name },
        )
    }
    const fail = (message: string): never => {
      throw new DocsError("DOCS_PAGE_AVAILABILITY_INVALID", message, {
        source: "file" in page && typeof page.file === "string" ? page.file : page.route,
        field: "when",
      })
    }
    conditionReferences(page.when, fail, (name, values) => {
      const axis = definitions.find((axis) => axis.name === name)
      if (!axis || values.some((value) => !axis.values.includes(value)))
        fail("Unknown Dimension or value in document condition: " + name + ".")
    })
  }
  const constraint = projectionCondition(policy)
  const constrained = new Set<string>()
  conditionReferences(
    constraint,
    (message) => invalid("dimensions", message),
    (name) => constrained.add(name),
  )
  function projections(identity: Identity, keys: ReadonlySet<string>, fixed: Context, limit = 64) {
    const closure = new Set<RegisteredDimension>()
    function include(axis: RegisteredDimension) {
      if (closure.has(axis)) return
      closure.add(axis)
      for (const dependency of registry.dependencies.get(axis) ?? []) include(dependency)
    }
    const definitions = registry.definitions(identity)
    for (const axis of definitions) if (keys.has(axis.name)) include(axis)
    const applicable =
      constraint && [...closure].some((axis) => constrained.has(axis.name)) ? constraint : undefined
    if (applicable) for (const axis of definitions) if (constrained.has(axis.name)) include(axis)
    const required = registry.graph.filter((axis) => closure.has(axis))
    const contexts = new Map<string, { context: Context; requested: Context }>()
    const steps = required.map((axis, index) => {
      const settled = new Set(required.slice(0, index).map(({ name }) => name))
      const conditions = required
        .slice(index)
        .flatMap((axis) =>
          [
            axis.when,
            ...Object.values(axis.valueConditions ?? {}),
            ...(axis.defaults?.map(({ when }) => when) ?? []),
          ].filter((condition) => condition !== undefined),
        )
      return { axis, settled, conditions, seen: new Set<string>(), next: new Set([axis.name]) }
    })
    // A dependency can have many distinct inputs that collapse to one output.
    // Bound actual resolver calls as well as the number of published contexts.
    const budget = limit * (required.length + 1) * 4
    let visited = 0
    const location = { document: identity.scope + "/" + identity.id }
    const pick = (effective: Context) =>
      Object.fromEntries(Object.entries(effective).filter(([name]) => keys.has(name)))
    const baseline = registry.resolve(identity, {}, {}, fixed).effective
    function visit(index: number, requested: Context, allowed: Condition | boolean) {
      if (allowed === false) return
      if (++visited > budget)
        throw new DocsError(
          "DOCS_CONTEXT_CONTENT_INVALID",
          "Reading context expansion exceeds " +
            budget +
            " resolution steps. Narrow the page's conditions.",
          location,
        )
      const state = registry.resolve(identity, requested, {}, fixed)
      const step = steps[index]
      if (!step) {
        const context = pick(state.effective)
        const key = canonicalJson(context)
        if (!contexts.has(key)) {
          if (contexts.size >= limit)
            throw new DocsError(
              "DOCS_CONTEXT_CONTENT_INVALID",
              "A page can publish up to " + limit + " reading contexts.",
              location,
            )
          contexts.set(key, { context, requested })
        }
        return
      }
      // Equal settled output and remaining predicates admit the same suffixes.
      const signature = canonicalJson([
        Object.fromEntries(
          Object.entries(pick(state.effective)).filter(([name]) => step.settled.has(name)),
        ),
        step.conditions.map((condition) =>
          remainingCondition(condition, state.effective, step.settled),
        ),
        allowed,
      ])
      if (step.seen.has(signature)) return
      step.seen.add(signature)
      const { name } = step.axis
      const values = !Object.hasOwn(fixed, name) ? state.available[name] : undefined
      // Reduce before resolving a candidate so impossible branches consume neither budget.
      if (!values?.length)
        visit(
          index + 1,
          requested,
          allowed === true || remainingCondition(allowed, state.effective, step.next),
        )
      else
        for (const value of values) {
          const next = { ...requested, [name]: value }
          visit(index + 1, next, allowed === true || remainingCondition(allowed, next, step.next))
        }
    }
    const absent = new Set(constrained)
    for (const { name } of required) absent.delete(name)
    visit(0, {}, remainingCondition(applicable, baseline, absent))
    const selected = matchesCondition(applicable, baseline)
      ? baseline
      : contexts.values().next().value?.context
    if (!selected)
      throw new DocsError(
        "DOCS_CONTEXT_CONTENT_INVALID",
        "No reading context satisfies the dimension policy.",
        location,
      )
    const current = pick(selected)
    const currentKey = canonicalJson(current)
    return {
      current,
      variants: [...contexts].flatMap(([key, variant]) => (key === currentKey ? [] : [variant])),
    }
  }
  return { ...registry, projections }
}

export interface DimensionRequest {
  requested?: Context
  persisted?: Context
  edition?: Context
  /** Host constraints take precedence over both the requested URL and the reading preference. */
  locked?: Context
}
export type DimensionReason = {
  key: string
  reason:
    | "value"
    | "compatibility"
    | "profile"
    | "fallback"
    | "explicit-edition"
    | "availability"
    | "conditional-value"
  requested?: string
  resolved?: string
}
export type DimensionStatus =
  "exact" | "compatible" | "fallback" | "ambiguous" | "unavailable" | "not-found"
export interface DimensionInspection<D extends Edition> {
  status: DimensionStatus
  requested: Context
  persisted?: Context
  effective: Context
  resolved: Context
  definitions: readonly RegisteredDimension[]
  active: readonly RegisteredDimension[]
  available: Readonly<Record<string, readonly string[]>>
  availability: { route: string; dimensions: Context; requires?: Context; when?: Condition }[]
  document?: D
  reasons: DimensionReason[]
  candidates?: readonly Context[]
}
function buildDimensionInspector<D extends Edition, R extends ReturnType<typeof dimensionView<D>>>(
  publication: DimensionPublication<D>,
  registry: R,
) {
  const policy = publication.dimensionPolicy
  const rules: Pick<ContextPolicy, "profiles" | "compatibility"> = policy ?? {}
  function inspect(identity: Identity, input: DimensionRequest = {}): DimensionInspection<D> {
    const definitions = registry.definitions(identity)
    const pages = registry.editions(identity)
    const conditional = definitions.some(
      (axis) => axis.when || axis.valueConditions || axis.defaults,
    )
    const requested = input.requested ?? {}
    const edition =
      input.edition &&
      Object.entries(input.locked ?? {}).every(
        ([name, value]) => !Object.hasOwn(input.edition!, name) || input.edition![name] === value,
      )
        ? input.edition
        : undefined
    const pinned =
      edition === undefined
        ? undefined
        : pages.find(
            ({ identity }) =>
              identity.dimensions === edition ||
              (Object.keys(identity.dimensions).length === Object.keys(edition).length &&
                matchesCondition(identity.dimensions, edition)),
          )
    const placement = (document: D | undefined) =>
      document && Object.hasOwn(publication.dimensionPlacements ?? {}, document.route)
        ? publication.dimensionPlacements?.[document.route]
        : undefined
    const evaluate = (page?: D, assumed = page?.identity.dimensions) =>
      registry.resolve(identity, requested, input.persisted, {
        ...placement(page),
        ...assumed,
        ...input.locked,
      })
    const fixed = { ...placement(pinned), ...edition, ...input.locked }
    const resolvedRequest = evaluate(pinned, edition)
    let { effective, available } = resolvedRequest
    const { reasons } = resolvedRequest
    const active = definitions.filter((axis) => Object.hasOwn(available, axis.name))
    if (rules.compatibility?.length || rules.profiles) {
      const compatibilityInput = {
        ...effective,
        ...Object.fromEntries(
          reasons.flatMap(({ key, reason, requested }) =>
            reason === "value" && requested !== undefined ? [[key, requested]] : [],
          ),
        ),
      }
      reasons.push(
        ...contextRestrictions(rules, compatibilityInput).map(
          ({ key, reason, value }): DimensionReason => ({ key, reason, requested: value }),
        ),
      )
    }
    const base = {
      requested,
      ...(input.persisted && { persisted: input.persisted }),
      effective,
      definitions,
      active,
      available,
      resolved: {},
      availability: pages.map((page) => ({
        route: page.route,
        dimensions: page.identity.dimensions,
        ...(page.availability && { requires: page.availability }),
        ...(page.when && { when: page.when }),
      })),
      reasons,
    }
    if (!pages.length) return { ...base, status: "not-found" }
    const assigned = (document: D, status: DimensionStatus): DimensionInspection<D> => {
      const selected = edition !== undefined ? { effective, available } : evaluate(document)
      const resolved: Context = {}
      const active = []
      for (const axis of definitions) {
        if (Object.hasOwn(selected.available, axis.name)) active.push(axis)
        if (
          (axis.kind === "preference" || Object.hasOwn(document.identity.dimensions, axis.name)) &&
          Object.hasOwn(selected.effective, axis.name)
        )
          resolved[axis.name] = selected.effective[axis.name]!
      }
      return {
        ...base,
        effective: status === "fallback" && !conditional ? effective : selected.effective,
        available: selected.available,
        active,
        status,
        document,
        resolved,
      }
    }
    function unavailable(choices: readonly D[]): DimensionInspection<D> {
      const alternate = choices[0]?.availability
      for (const [key, value] of Object.entries(alternate ?? {}))
        if (effective[key] !== value)
          reasons.push({ key, reason: "availability", requested: effective[key], resolved: value })
      return { ...base, status: "unavailable" }
    }
    if (edition !== undefined) {
      const selected = pinned
      if (!selected || Object.entries(edition).some(([name, value]) => effective[name] !== value))
        return { ...base, status: "unavailable" }
      // The URL fixes the delivered edition. Keep a rejected preference in requested and
      // derive a safe binding value without overwriting the remembered selection.
      const rejected = new Set(
        reasons.flatMap(({ key, reason }) =>
          (reason === "compatibility" || reason === "profile") &&
          definitions.find((axis) => axis.name === key)?.kind === "preference"
            ? [key]
            : [],
        ),
      )
      if (rejected.size) {
        const safe = registry.resolve(identity, requested, input.persisted, fixed, rejected)
        const defaults: Context = {}
        for (const axis of definitions) {
          if (!rejected.has(axis.name)) continue
          const candidate = axis.default
          if (
            candidate !== undefined &&
            contextRestrictions(rules, { ...safe.effective, ...defaults, [axis.name]: candidate })
              .length === 0
          ) {
            rejected.delete(axis.name)
            defaults[axis.name] = candidate
          }
        }
        const corrected = registry.resolve(
          identity,
          requested,
          input.persisted,
          { ...defaults, ...fixed },
          rejected,
        )
        effective = corrected.effective
        available = corrected.available
        for (const reason of reasons) {
          if (Object.hasOwn(effective, reason.key)) reason.resolved = effective[reason.key]
        }
        Object.assign(base, {
          effective,
          available,
          active: definitions.filter((axis) => Object.hasOwn(available, axis.name)),
        })
      }
      for (const [key, value] of Object.entries(edition)) {
        if (Object.hasOwn(requested, key) && requested[key] !== value)
          reasons.push({
            key,
            requested: requested[key],
            resolved: value,
            reason: "explicit-edition",
          })
      }
      return documentApplies(selected, effective)
        ? assigned(selected, "exact")
        : unavailable([selected])
    }
    if (
      reasons.some(
        ({ key, reason }) =>
          reason !== "conditional-value" &&
          (reason !== "value" ||
            definitions.find((axis) => axis.name === key)?.kind !== "preference"),
      )
    )
      return { ...base, status: "unavailable" }
    const eligible = pages.filter((page) => {
      const placementContext = placement(page)
      if (!placementContext && !conditional) return documentApplies(page, effective)
      const candidate = evaluate(page).effective
      return (
        matchesCondition(page.identity.dimensions, candidate) && documentApplies(page, candidate)
      )
    })
    const strict = resolveDocumentContext(eligible, effective)
    if (strict.status === "ambiguous")
      return { ...base, status: "ambiguous", candidates: strict.candidates }
    if (strict.status === "exact") {
      const shared = definitions.some(
        (axis) =>
          axis.kind === "edition" &&
          Object.hasOwn(effective, axis.name) &&
          !Object.hasOwn(strict.value.identity.dimensions, axis.name),
      )
      return assigned(strict.value, shared ? "compatible" : "exact")
    }

    // Rank only published editions. Missing axes may be supplied by a unique edition.
    // A mismatch can move only to the declared fallback for that axis.
    let best = Infinity
    let matches: D[] = []
    candidate: for (const page of eligible) {
      let cost = 0
      for (const [name, value] of Object.entries(page.identity.dimensions)) {
        if (!Object.hasOwn(effective, name) || effective[name] === value) continue
        const fallback =
          definitions.find((axis) => axis.name === name)?.fallback ??
          (name === registry.localeKey && policy?.fallbackToDefaultLocale
            ? policy.defaultLocale
            : undefined)
        if (value !== fallback) continue candidate
        cost++
      }
      if (cost > best) continue
      const candidate = evaluate(page).effective
      if (
        Object.entries(page.identity.dimensions).some(([key, value]) => candidate[key] !== value) ||
        !documentApplies(page, candidate) ||
        contextRestrictions(rules, candidate).length > 0
      )
        continue
      if (cost < best) {
        matches = []
        best = cost
      }
      matches.push(page)
    }
    if (matches.length > 1) {
      // Resolve specificity again when fallback puts several selectors on the same effective context.
      const corrections = matches.map((page) =>
        Object.fromEntries(
          Object.entries(page.identity.dimensions).filter(
            ([key, value]) => effective[key] !== value,
          ),
        ),
      )
      const common = canonicalJson(corrections[0])
      if (corrections.every((change) => canonicalJson(change) === common)) {
        const best = resolveDocumentContext(matches, { ...effective, ...corrections[0] })
        if (best.status === "exact") matches = [best.value]
        else if (best.status === "ambiguous")
          return { ...base, status: "ambiguous", candidates: best.candidates }
      }
      if (matches.length > 1)
        return {
          ...base,
          status: "ambiguous",
          candidates: matches.map((page) => page.identity.dimensions),
        }
    }
    const document = matches[0]
    if (!document) return unavailable(eligible.length ? [] : pages)
    for (const [key, value] of Object.entries(document.identity.dimensions))
      if (Object.hasOwn(effective, key) && effective[key] !== value)
        reasons.push({ key, reason: "fallback", requested: effective[key], resolved: value })
    return assigned(document, best ? "fallback" : "compatible")
  }
  return {
    registry,
    inspect,
    includesEdition(page: D, requested: Context) {
      const { identity } = page
      const conditional = registry
        .definitions(identity)
        .some(
          (axis) =>
            Object.hasOwn(identity.dimensions, axis.name) && (axis.when || axis.valueConditions),
        )
      return (
        !conditional || !!inspect(identity, { edition: identity.dimensions, requested }).document
      )
    },
  }
}

/** Read-only context inspection also serves pinned hosts that do not own any mutable selection state. */
export function createDimensionInspector<D extends Edition>(publication: DimensionPublication<D>) {
  return buildDimensionInspector(
    publication,
    buildDimensionRegistry(
      publication.documents,
      publication.dimensionDeclarations ?? [],
      publication.dimensionPolicy,
      validatePublishedDimensions,
    ),
  )
}

/** A pinned manifest carries the definitions resolved by its verified producer. */
export function inspectPinnedDimensions<D extends Edition>(publication: DimensionPublication<D>) {
  const { documents, dimensionGraph, dimensionPolicy } = publication
  return buildDimensionInspector(
    publication,
    dimensionView(documents, dimensionGraph ?? [], dimensionPolicy),
  )
}

/** Address a Context key explicitly bound to this Dimension's semantic selection. */
export function dimensionPersistenceBinding(axis: RegisteredDimension): ContextPersistenceBinding {
  const { owner } = axis
  return {
    id: axis.id,
    scope: owner.kind,
    policy: axis.persistence,
    identity:
      owner.kind === "project"
        ? undefined
        : {
            scope: owner.scope,
            ...(owner.kind === "document" && { document: { scope: owner.scope, id: owner.id } }),
          },
  }
}

export function createDimensionRuntime<D extends Edition>(
  publication: DimensionPublication<D>,
  options: { persistence?: PersistenceRuntime } = {},
) {
  const reader = buildDimensionInspector(
    publication,
    buildDimensionRegistry(
      publication.documents,
      publication.dimensionDeclarations ?? [],
      publication.dimensionPolicy,
      defineDimensions,
    ),
  )
  const { registry } = reader
  validateDimensionOwnership(registry)
  const selectable = registry.all.filter((axis) => axis.values.length)
  const axes = new Map(selectable.map((axis) => [axis.id, axis]))
  const persistence = options.persistence ?? createPersistenceRuntime({ projectId: "dimensions" })
  const bindings = Object.fromEntries(
    selectable.map((axis) => [axis.id, dimensionPersistenceBinding(axis)]),
  )
  // Applying an edition or a fallback never writes to these selection slots.
  const selections = createContextStore(
    selectable.map((axis) => ({
      id: axis.id,
      default: axis.default ?? axis.values[0]!,
      values: axis.values,
      persistence: axis.persistence,
    })),
    { bindings, persistence },
  )
  const listeners = new Set<() => void>()
  let revision = 0
  selections.subscribeResolution(
    selectable.map((axis) => axis.id),
    () => {
      revision++
      for (const listener of [...listeners]) listener()
    },
  )
  function inspect(identity: Identity, input: DimensionRequest = {}) {
    const definitions = registry.definitions(identity)
    const remembered = Object.fromEntries(
      definitions.flatMap((axis) => {
        const value = axes.has(axis.id) ? selections.resolution(axis.id).requested : undefined
        return typeof value === "string" ? [[axis.name, value]] : []
      }),
    )
    const requested: Context = { ...remembered, ...input.requested }
    const persisted: Context = Object.fromEntries(
      definitions.flatMap((axis) => {
        const value = axes.has(axis.id) ? selections.resolution(axis.id).persisted : undefined
        return typeof value === "string" ? [[axis.name, value]] : []
      }),
    )
    return { ...reader.inspect(identity, { ...input, requested, persisted }), persisted }
  }
  function validateSelection(
    identity: Identity,
    name: string,
    value: string | undefined,
    input: DimensionRequest = {},
  ) {
    const axis = registry.definitions(identity).find((axis) => axis.name === name)
    if (input.locked && Object.hasOwn(input.locked, name))
      throw new DocsError("DOCS_CONTEXT_READ_ONLY", "Dimension is locked.", { field: name })
    if (!axis || (value !== undefined && !axis.values.includes(value)))
      throw new DocsError(
        "DOCS_CONTEXT_UNAVAILABLE",
        "Unknown dimension or value for this document.",
        { field: name },
      )
    if (value !== undefined) {
      const next = inspect(identity, {
        ...input,
        ...(axis.kind === "edition" && { edition: undefined }),
        requested: { ...input.requested, [name]: value },
      })
      if (
        !next.available[name]?.includes(value) ||
        next.reasons.some(
          ({ key, reason }) =>
            key === name &&
            (reason === "value" || reason === "compatibility" || reason === "profile"),
        )
      )
        throw new DocsError("DOCS_CONTEXT_UNAVAILABLE", "Incompatible dimension selection.", {
          field: name,
        })
    }
    return axis
  }
  return {
    registry,
    inspect,
    includesEdition: reader.includesEdition,
    revision: () => revision,
    dispose() {
      selections.dispose()
      if (!options.persistence) persistence.dispose()
      listeners.clear()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    validateSelection,
    select(
      identity: Identity,
      name: string,
      value: string | undefined,
      input: DimensionRequest = {},
    ) {
      const axis = validateSelection(identity, name, value, input)
      if (!axes.has(axis.id)) return
      if (value === undefined) selections.reset(axis.id)
      else selections.set(axis.id, value)
    },
    choices(identity: Identity, name: string, input: DimensionRequest = {}) {
      const state = inspect(identity, input)
      const axis = state.definitions.find((axis) => axis.name === name)
      return (state.available[name] ?? []).map((value) => {
        const next = inspect(identity, {
          ...input,
          ...(axis?.kind === "edition" && { edition: undefined }),
          requested: { ...input.requested, [name]: value },
        })
        const available =
          (!input.locked || !Object.hasOwn(input.locked, name) || input.locked[name] === value) &&
          (axis?.kind === "preference"
            ? next.effective[name] === value &&
              (!!next.document || next.reasons.some(({ reason }) => reason === "availability"))
            : !!next.document && next.resolved[name] === value)
        return {
          value,
          current: (state.resolved[name] ?? state.effective[name]) === value,
          requested: state.requested[name] === value,
          available,
          route: next.document?.route,
          reasons: next.reasons,
        }
      })
    },
  }
}
