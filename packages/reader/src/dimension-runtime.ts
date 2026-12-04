import { createContextStore } from "./context-store.js"
import type { ContextPersistenceBinding, PersistenceRuntime } from "./persistence.js"
import {
  defineDimensions,
  validateContext,
  validatePublishedDimensions,
  type Dimension,
  type DimensionDefinitions,
  type ContextPolicy,
  type ReadingPreferences,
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
  sources: readonly string[]
}
/** A document can require a reading preference without changing its edition identity or route. */
export function availableForContext(requirements: Context | undefined, context: Context) {
  return (
    !requirements || Object.entries(requirements).every(([key, value]) => context[key] === value)
  )
}
interface Edition {
  availability?: Context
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
  preferences?: ReadingPreferences
}

function ownerId(owner: DimensionOwner) {
  if (owner.kind === "project") return "project"
  const scope = encodeURIComponent(owner.scope)
  return owner.kind === "scope"
    ? "scope:" + scope
    : "document:" + scope + "/" + encodeURIComponent(owner.id)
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
  const groups = new Map<string, D[]>()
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
      values: axis.values ?? [],
      sources: [source],
    }
    declared.set(id, signature)
    if (!axis.values)
      discovered.set(
        id,
        new Set([axis.default, axis.fallback].filter((v): v is string => v !== undefined)),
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

  const visible = new Map<string, RegisteredDimension[]>()
  const ranks = new Map(policy?.order.map((name, index) => [name, index]))
  const rank = (name: string) => ranks.get(name) ?? ranks.size
  for (const document of documents) {
    const { identity } = document
    const key = docKey(identity)
    const group = groups.get(key)
    if (group) group.push(document)
    else groups.set(key, [document])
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
  function definitions(identity: Identity) {
    const key = docKey(identity)
    let axes = visible.get(key)
    if (!axes) {
      axes = owners(identity)
        .flatMap((owner) => [...(byOwner.get(owner)?.values() ?? [])])
        .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, "en"))
      if (groups.has(key)) visible.set(key, axes)
    }
    return axes
  }
  const policies = new WeakMap<RegisteredDimension[], ContextPolicy>()
  function policyFor(identity: Identity): ContextPolicy {
    const axes = definitions(identity)
    let visiblePolicy = policies.get(axes)
    if (!visiblePolicy) {
      visiblePolicy = {
        profiles: policy?.profiles,
        compatibility: policy?.compatibility,
        dimensions: Object.fromEntries(
          axes.map(({ name, owner, id, sources, ...dimension }) => [name, dimension]),
        ),
      }
      policies.set(axes, visiblePolicy)
    }
    return visiblePolicy
  }
  return {
    localeKey,
    definitions,
    policyFor,
    editions: (identity: Identity): readonly D[] => groups.get(docKey(identity)) ?? [],
    all: [...byOwner.values()]
      .flatMap((map) => [...map.values()])
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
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
    if (!page.availability) continue
    const definitions = registry.definitions(page.identity)
    for (const [name, value] of Object.entries(page.availability)) {
      const axis = definitions.find((axis) => axis.name === name)
      if (axis?.kind !== "preference" || !axis.values.includes(value))
        throw new DocsError(
          "DOCS_PAGE_AVAILABILITY_INVALID",
          "Expected a declared preference Dimension value.",
          { source: page.route, field: "availability." + name },
        )
    }
  }
  return registry
}

export interface DimensionRequest {
  requested?: Context
  edition?: Context
  /** Host constraints take precedence over both the requested URL and the reading preference. */
  locked?: Context
}
export type DimensionReason = {
  key: string
  reason: "value" | "compatibility" | "profile" | "fallback" | "explicit-edition" | "availability"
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
  availability: { route: string; dimensions: Context; requires?: Context }[]
  document?: D
  reasons: DimensionReason[]
  candidates?: readonly Context[]
}
interface DimensionStorage {
  read(id: string): unknown
  write(id: string, value: string | undefined): void
}

/** Lift legacy project preferences into the same scoped registry used by new declarations. */
export function dimensionDeclarationsFor(
  publication: Pick<DimensionPublication<Edition>, "dimensionDeclarations" | "preferences">,
): DimensionDeclaration[] {
  const declarations = [...(publication.dimensionDeclarations ?? [])]
  const project = new Map(
    declarations
      .filter((entry) => entry.owner.kind === "project")
      .flatMap((entry) => Object.entries(entry.definitions)),
  )
  const preferences: Record<string, Dimension> = Object.create(null)
  for (const [name, preference] of Object.entries(publication.preferences ?? {})) {
    const existing = project.get(name)
    if (!existing) preferences[name] = { ...preference, kind: "preference" }
    else if (
      existing.kind !== "preference" ||
      existing.default !== preference.default ||
      canonicalJson(existing.values) !== canonicalJson(preference.values)
    )
      invalid("project:" + name, "Reading preference conflicts with project dimensions.")
  }
  if (Object.keys(preferences).length)
    declarations.push({
      owner: { kind: "project" },
      definitions: preferences,
      source: "preferences",
    })
  return declarations
}

function buildDimensionInspector<D extends Edition>(
  publication: DimensionPublication<D>,
  validate?: (definitions: DimensionDefinitions) => unknown,
) {
  const policy = publication.dimensionPolicy
  const registry = buildDimensionRegistry(
    publication.documents,
    dimensionDeclarationsFor(publication),
    policy,
    validate,
  )
  function inspect(identity: Identity, input: DimensionRequest = {}): DimensionInspection<D> {
    const definitions = registry.definitions(identity)
    const pages = registry.editions(identity)
    const requested = input.requested ?? {}
    const defaults = Object.fromEntries(
      definitions
        .filter((axis) => axis.default !== undefined)
        .map((axis) => [axis.name, axis.default!]),
    )
    const edition =
      input.edition &&
      Object.entries(input.locked ?? {}).every(
        ([name, value]) => !Object.hasOwn(input.edition!, name) || input.edition![name] === value,
      )
        ? input.edition
        : undefined
    const effective: Context = { ...defaults, ...requested, ...edition, ...input.locked }
    const rules = registry.policyFor(identity)
    const reasons: DimensionReason[] = validateContext(rules, effective).reasons.map(
      ({ key, reason, value }) => ({ key, reason, requested: value }),
    )
    const base = {
      requested,
      effective,
      definitions,
      resolved: {},
      availability: pages.map((page) => ({
        route: page.route,
        dimensions: page.identity.dimensions,
        ...(page.availability && { requires: page.availability }),
      })),
      reasons,
    }
    if (!pages.length) return { ...base, status: "not-found" }
    const assigned = (document: D, status: DimensionStatus): DimensionInspection<D> => {
      const preferences = Object.fromEntries(
        definitions
          .filter((axis) => axis.kind === "preference" && Object.hasOwn(effective, axis.name))
          .map((axis) => [axis.name, effective[axis.name]!]),
      )
      return {
        ...base,
        status,
        document,
        resolved: { ...preferences, ...document.identity.dimensions },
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
      const editionKey = canonicalJson(edition)
      const selected = pages.find((page) => canonicalJson(page.identity.dimensions) === editionKey)
      if (!selected) return { ...base, status: "unavailable" }
      // The URL fixes the delivered edition. Keep a rejected preference in requested and
      // derive a safe binding value without overwriting the remembered selection.
      const rejected = new Set(reasons.map((reason) => reason.key))
      const preferences = definitions.filter(
        (axis) => axis.kind === "preference" && rejected.has(axis.name),
      )
      for (const axis of preferences) delete effective[axis.name]
      for (const axis of preferences) {
        const value = axis.default
        if (
          value !== undefined &&
          validateContext(rules, { ...effective, [axis.name]: value }).valid
        )
          effective[axis.name] = value
        for (const reason of reasons)
          if (reason.key === axis.name && Object.hasOwn(effective, axis.name))
            reason.resolved = effective[axis.name]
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
      return availableForContext(selected.availability, effective)
        ? assigned(selected, "exact")
        : unavailable([selected])
    }
    if (reasons.length) return { ...base, status: "unavailable" }
    const eligible = pages.filter((page) => availableForContext(page.availability, effective))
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
          rules.dimensions[name]?.fallback ??
          (name === registry.localeKey && policy?.fallbackToDefaultLocale
            ? policy.defaultLocale
            : undefined)
        if (value !== fallback) continue candidate
        cost++
      }
      if (
        cost > best ||
        !validateContext(rules, { ...effective, ...page.identity.dimensions }).valid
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
  return { registry, inspect }
}

/** Read-only context inspection also serves pinned hosts that do not own any mutable selection state. */
export function createDimensionInspector<D extends Edition>(publication: DimensionPublication<D>) {
  return buildDimensionInspector(publication, validatePublishedDimensions)
}

/** A pinned manifest was compiled with the authoring validators and verified by its inventory hash. */
export function inspectPinnedDimensions<D extends Edition>(publication: DimensionPublication<D>) {
  return buildDimensionInspector(publication)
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
    legacy: [
      { kind: "dimension", id: axis.id },
      ...(owner.kind === "project" && axis.contextKey
        ? [{ kind: "context" as const, id: axis.contextKey }]
        : []),
    ],
  }
}

export function createDimensionRuntime<D extends Edition>(
  publication: DimensionPublication<D>,
  options: { storage?: Record<string, DimensionStorage>; persistence?: PersistenceRuntime } = {},
) {
  const reader = buildDimensionInspector(publication, defineDimensions)
  const { registry } = reader
  validateDimensionOwnership(registry)
  const selectable = registry.all.filter((axis) => axis.values.length)
  const axes = new Map(selectable.map((axis) => [axis.id, axis]))
  const storage = Object.fromEntries(
    Object.entries(options.storage ?? {}).map(([name, adapter]) => [
      name,
      {
        read(id: string) {
          const value = adapter.read(id)
          return typeof value === "string" && axes.get(id)?.values.includes(value)
            ? value
            : undefined
        },
        write(id: string, value: unknown) {
          adapter.write(id, typeof value === "string" ? value : undefined)
        },
      },
    ]),
  )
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
    { storage: options.storage && storage, bindings, persistence: options.persistence },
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
    return { ...reader.inspect(identity, { ...input, requested }), persisted }
  }
  return {
    registry,
    inspect,
    revision: () => revision,
    dispose() {
      selections.dispose()
      listeners.clear()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    select(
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
      if (
        value !== undefined &&
        !inspect(identity, {
          requested: { ...inspect(identity, input).effective, [name]: value },
          locked: input.locked,
        }).reasons.every(
          (reason) => reason.reason === "fallback" || reason.reason === "availability",
        )
      )
        throw new DocsError("DOCS_CONTEXT_UNAVAILABLE", "Incompatible dimension selection.", {
          field: name,
        })
      if (!axes.has(axis.id)) return
      if (value === undefined) selections.reset(axis.id)
      else selections.set(axis.id, value)
    },
    choices(identity: Identity, name: string, input: DimensionRequest = {}) {
      const state = inspect(identity, input)
      const axis = state.definitions.find((axis) => axis.name === name)
      return (axis?.values ?? []).map((value) => {
        const next = inspect(identity, {
          requested: { ...state.effective, [name]: value },
          locked: input.locked,
        })
        const available =
          (!input.locked || !Object.hasOwn(input.locked, name) || input.locked[name] === value) &&
          ((!!next.document && (axis!.kind === "preference" || next.resolved[name] === value)) ||
            (axis!.kind === "preference" &&
              next.reasons.length > 0 &&
              next.reasons.every(({ reason }) => reason === "availability")))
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
