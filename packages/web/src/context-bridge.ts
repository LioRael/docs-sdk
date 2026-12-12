import { contextParameter } from "./context-url.js"
import type { Context } from "@docs-sdk-dev/reader"
import {
  createDimensionInspector,
  DocsError,
  validateContext,
  type Identity,
  type Manifest,
} from "@docs-sdk-dev/reader"
import type { ContentScope } from "@docs-sdk-dev/core"
import { dimensionPersistenceBinding, type RegisteredDimension } from "@docs-sdk-dev/reader"
import {
  createContextStore,
  createPersistenceRuntime,
  type ContextController,
  type PublishedContext,
  type PersistenceSnapshot,
} from "@docs-sdk-dev/core/context"
import { createCookiePersistenceAdapter } from "./persistence.js"

type StoreOptions = NonNullable<Parameters<typeof createContextStore>[1]>
type ScopeIdentity = StoreOptions["identity"]

export interface IslandContext {
  (
    name: string,
    placement?: ContentScope,
    lifetime?: AbortSignal,
    identity?: ScopeIdentity,
  ): ContextController | undefined
  contentValues?: (element: HTMLElement, lifetime: AbortSignal) => ContextController | undefined
  observeSelectors?(
    ids: readonly string[],
    publish: (values: Record<string, string>) => void,
    options?: { identity?: ScopeIdentity; placement?: ContentScope },
  ): () => void
}

export type ContextDimensionBindings = NonNullable<StoreOptions["bindings"]>

export function contextDimensionBindings(
  contract: PublishedContext,
  axes: readonly RegisteredDimension[],
): ContextDimensionBindings {
  const registered = new Map(axes.map((axis) => [axis.id, axis]))
  return Object.fromEntries(
    Object.entries(contract.dimensionBindings ?? {}).flatMap(([key, id]) => {
      const axis = registered.get(id)
      return axis ? [[key, dimensionPersistenceBinding(axis)]] : []
    }),
  )
}

export function createContextBridge(
  contract: PublishedContext,
  options: StoreOptions & { signal: AbortSignal },
) {
  const locked = new Set([...(contract.locked ?? []), ...(options.locked ?? [])])
  const selection = contract.dimensionSelection
  const defaults = Object.fromEntries(
    Object.entries(selection?.policy?.dimensions ?? {}).flatMap(([name, axis]) =>
      axis.default === undefined ? [] : [[name, axis.default]],
    ),
  )
  const policy = selection?.policy
  const conditional = Object.values(policy?.dimensions ?? {}).some(
    (axis) =>
      axis.when ||
      axis.defaults ||
      axis.values?.some((value) => typeof value !== "string" && value.when),
  )
  const resolver =
    conditional && selection && policy
      ? createDimensionInspector({
          documents: [],
          dimensionPolicy: {
            order: [],
            axes: policy.dimensions,
            profiles: policy.profiles,
            compatibility: policy.compatibility,
          },
        })
      : undefined
  const bound = Object.keys(contract.dimensionBindings ?? {}).map(
    (key) => [key, selection?.names[key] ?? key] as const,
  )
  const projectedKeys = new Set(bound.map(([key]) => key))
  let previous: readonly unknown[] | undefined
  let projected: ReturnType<NonNullable<StoreOptions["resolveSelection"]>["resolve"]>
  const catalog = { scope: "", id: "" }
  const root = createContextStore(contract.keys, {
    ...options,
    ...(resolver &&
      selection && {
        resolveSelection: {
          keys: projectedKeys,
          resolve(raw) {
            const entries = bound.map(([key, axis]) => [key, axis, raw(key)] as const)
            const signature = entries.map(([, , value]) => value)
            if (previous?.every((value, index) => value === signature[index])) return projected
            const requested = Object.fromEntries(
              entries.flatMap(([, axis, value]) =>
                typeof value === "string" ? [[axis, value]] : [],
              ),
            )
            const { effective, available } = resolver.inspect(catalog, {
              requested,
              locked: selection.edition,
            })
            previous = signature
            return (projected = {
              values: Object.fromEntries(
                bound.flatMap(([key, axis]) =>
                  Object.hasOwn(effective, axis) ? [[key, effective[axis]!]] : [],
                ),
              ),
              choices: Object.fromEntries(bound.map(([key, axis]) => [key, available[axis] ?? []])),
            })
          },
        },
      }),
    ...(locked.size && { locked: [...locked] }),
    ...((locked.size || resolver) && {
      values: Object.fromEntries(
        Object.entries(options.values ?? {}).filter(
          ([id, value]) =>
            !contract.locked?.includes(id) &&
            !(resolver && projectedKeys.has(id) && value === null),
        ),
      ),
    }),
    validateSelection(key, value, read, identity) {
      const name = selection?.names[key] ?? key
      const changed = value ?? contract.keys.find(({ id }) => id === key)?.default
      if (
        selection?.policy &&
        typeof changed === "string" &&
        Object.hasOwn(contract.dimensionBindings ?? {}, key)
      ) {
        const values = { ...defaults, ...selection.edition }
        for (const [id, axis] of bound) {
          const current = read(id)
          if (typeof current === "string") values[axis] = current
        }
        values[name] = changed
        // Changing a parent may deactivate a remembered choice or replace it with a fallback.
        const effective =
          resolver?.registry.resolve(catalog, values, {}, selection.edition).effective ?? values
        if (!validateContext(selection.policy, effective).valid)
          throw new DocsError("DOCS_CONTEXT_UNAVAILABLE", "Incompatible dimension selection.", {
            field: key,
          })
      }
      options.validateSelection?.(key, value, read, identity)
    },
  })
  const keys = new Set(contract.keys.map((key) => key.id))
  if (options.signal.aborted) root.dispose()
  else options.signal.addEventListener("abort", () => root.dispose(), { once: true })
  function placementOptions(placement?: ContentScope, identity?: ScopeIdentity) {
    return {
      ...placement,
      identity,
      inheritWrites: identity !== undefined,
      values: Object.fromEntries(
        Object.entries(placement?.values ?? {}).filter(([id]) => !locked.has(id)),
      ),
    }
  }
  const bridge: IslandContext = (name, placement, lifetime, identity) => {
    if (options.signal.aborted || lifetime?.aborted || !Object.hasOwn(contract.grants, name)) return
    const grant = contract.grants[name]!
    const scope = grant.scope
      ? root.scope({
          ...grant.scope,
          overrideLocks: grant.scope.locked?.filter(
            (id) => contract.locked?.includes(id) && !options.locked?.includes(id),
          ),
        })
      : root
    const effective =
      placement || identity ? scope.scope(placementOptions(placement, identity)) : scope
    const owner = scope === root ? effective : scope
    if (owner !== root) lifetime?.addEventListener("abort", () => owner.dispose(), { once: true })
    return effective.bridge(grant)
  }
  bridge.contentValues = (element, lifetime) => {
    if (options.signal.aborted || lifetime.aborted) return
    const section = element.closest<HTMLElement>("[data-docs-context-section]")?.dataset
      .docsContextSection
    if (!section) return root.bridge({ read: [...keys] })
    const scope = root.scope(placementOptions(undefined, { ...options.identity, section }))
    lifetime.addEventListener("abort", () => scope.dispose(), { once: true })
    return scope.bridge({ read: [...keys] })
  }
  bridge.observeSelectors = (ids, publish, placementInput) => {
    if (options.signal.aborted) return () => {}
    const { identity, placement } = placementInput ?? {}
    const scope = identity || placement ? root.scope(placementOptions(placement, identity)) : root
    const stop = scope.observe((context) => {
      const values: Record<string, string> = {}
      for (const id of ids) {
        if (!keys.has(id)) continue
        const value = context.get(id)
        if (typeof value === "string") values[id] = value
      }
      return values
    }, publish)
    return () => {
      stop()
      if (scope !== root) scope.dispose()
    }
  }
  return { root, bridge }
}

type ContextInputs = Pick<
  StoreOptions,
  "identity" | "values" | "requested" | "bindings" | "persistence" | "locked" | "validateSelection"
> & {
  edition?: Readonly<Record<string, string>>
  url?: URL
  /** Hosts with a published Dimension policy can expose additional keys in their URL. */
  urlKeys?: readonly string[]
}

export interface ContextSnapshot {
  values: NonNullable<StoreOptions["values"]>
  requested: NonNullable<StoreOptions["requested"]>
  persisted?: Context
  persistence?: PersistenceSnapshot
}

export function readingContextSurface(
  contract: PublishedContext,
  reading: {
    requested: Context
    effective: Context
    persisted?: Context
    locked?: Context
    fallback?: Context
  },
) {
  const values: ContextSnapshot["values"] = {}
  const requested: ContextSnapshot["requested"] = {}
  const persisted: Context = {}
  const locked = new Set(contract.locked)
  const keys = contract.keys.map((key) => {
    if (!Object.hasOwn(contract.dimensionBindings ?? {}, key.id)) return key
    const name = contract.dimensionSelection?.names[key.id] ?? key.id
    if (Object.hasOwn(reading.requested, name)) requested[key.id] = reading.requested[name]!
    if (Object.hasOwn(reading.persisted ?? {}, name)) persisted[key.id] = reading.persisted![name]!
    if (Object.hasOwn(reading.fallback ?? {}, name)) requested[key.id] = reading.fallback![name]!
    if (Object.hasOwn(reading.effective, name)) values[key.id] = reading.effective[name]!
    if (!Object.hasOwn(reading.locked ?? {}, name)) return key
    locked.add(key.id)
    return { ...key, default: reading.locked![name]! }
  })
  const snapshot: ContextSnapshot = { values, requested, persisted }
  return {
    contract:
      locked.size === (contract.locked?.length ?? 0)
        ? contract
        : { ...contract, keys, locked: [...locked] },
    snapshot,
  }
}

function parameterKey(contract: PublishedContext, key: string) {
  return Object.hasOwn(contract.dimensionBindings ?? {}, key)
    ? (contract.dimensionSelection?.names[key] ?? key)
    : key
}

function urlKeys(contract: PublishedContext, input: ContextInputs) {
  return contract.keys.filter(
    (key) =>
      key.writable !== false &&
      !contract.locked?.includes(key.id) &&
      !input.locked?.includes(key.id) &&
      (key.url !== false || input.urlKeys?.includes(key.id)) &&
      key.values?.every((value) => typeof value === "string") &&
      !Object.hasOwn(input.edition ?? {}, parameterKey(contract, key.id)),
  )
}

function contextRequest(contract: PublishedContext, input: ContextInputs, url?: URL) {
  const requested = Object.create(null) as NonNullable<StoreOptions["requested"]>
  for (const key of contract.keys) {
    if (contract.locked?.includes(key.id) || input.locked?.includes(key.id)) continue
    const edition = input.edition?.[parameterKey(contract, key.id)]
    if (edition !== undefined && key.values?.includes(edition)) requested[key.id] = edition
    else if (Object.hasOwn(input.requested ?? {}, key.id))
      requested[key.id] = input.requested![key.id]!
  }
  for (const key of urlKeys(contract, input)) {
    const value = url?.searchParams.get(contextParameter(parameterKey(contract, key.id)))
    if (value != null && key.values!.includes(value)) requested[key.id] = value
  }
  return requested
}

/** Resolve a request once, and serialize only this publication's visible Context keys. */
export async function createContextSnapshot(
  contract: PublishedContext,
  input: ContextInputs & { signal?: AbortSignal } = {},
): Promise<ContextSnapshot> {
  const lifetime = new AbortController()
  const signal = input.signal ? AbortSignal.any([input.signal, lifetime.signal]) : lifetime.signal
  signal.throwIfAborted()
  try {
    const requested = contextRequest(contract, input, input.url)
    const { root } = createContextBridge(contract, { ...input, requested, signal })
    if (input.persistence) {
      const cancelled =
        input.signal &&
        new Promise<never>((_, reject) => {
          if (signal.aborted) reject(signal.reason)
          else signal.addEventListener("abort", () => reject(signal.reason), { once: true })
        })
      const restoring = input.persistence.restore()
      await (cancelled ? Promise.race([restoring, cancelled]) : restoring)
    }
    signal.throwIfAborted()
    const persisted = Object.fromEntries(
      contract.keys.flatMap(({ id }) => {
        const value = root.resolution(id).persisted
        return typeof value === "string" ? [[id, value]] : []
      }),
    )
    return {
      values: Object.fromEntries(contract.keys.map(({ id }) => [id, root.get(id)])),
      requested: { ...requested },
      ...(Object.keys(persisted).length && { persisted }),
      ...(input.persistence && { persistence: root.persistenceSnapshot() }),
    }
  } finally {
    lifetime.abort()
  }
}

type RequestPersistence = Omit<Parameters<typeof createPersistenceRuntime>[0], "defer" | "initial">

export async function createRequestContextSnapshot(
  contract: PublishedContext,
  input: Omit<ContextInputs, "persistence"> &
    RequestPersistence & {
      cookie?: string
      signal?: AbortSignal
    },
): Promise<ContextSnapshot> {
  input.signal?.throwIfAborted()
  const { cookie, adapters = [], signal, ...options } = input
  const persistence = createPersistenceRuntime({
    ...options,
    adapters: adapters.some(({ id }) => id === "cookie")
      ? adapters
      : [...adapters, createCookiePersistenceAdapter({ readCookie: () => cookie ?? "" })],
  })
  try {
    return await createContextSnapshot(contract, { ...input, persistence, signal })
  } finally {
    persistence.dispose()
  }
}

/** Attach after hydration. Popstate updates requests, while only an explicit selection updates the URL. */
export function createBrowserContextBridge(
  contract: PublishedContext,
  input: ContextInputs & {
    signal: AbortSignal
    window?: Window
    snapshot?: ContextSnapshot
    urlSync?: boolean
    defer?: boolean
    onSelect?: (
      id: string,
      value: Parameters<NonNullable<StoreOptions["onSelect"]>>[1],
    ) => void | false
  },
) {
  const browser = input.urlSync === false ? undefined : (input.window ?? globalThis.window)
  const enabled = new Set(urlKeys(contract, input).map(({ id }) => id))
  const browserUrl = () => (browser ? new URL(browser.location.href) : input.url)
  let active = false
  let syncPending = false
  const requested =
    input.defer && input.snapshot
      ? input.snapshot.values
      : contextRequest(contract, input, input.defer ? input.url : browserUrl())
  const session = createContextBridge(contract, {
    ...input,
    requested,
    onSelect(id, value) {
      if (!active) return
      const before = browser?.location.href
      const handled = input.onSelect?.(id, value) === false
      if (!handled && browser && enabled.has(id)) {
        const url = new URL(browser.location.href)
        const parameter = contextParameter(parameterKey(contract, id))
        if (typeof value === "string") url.searchParams.set(parameter, value)
        else url.searchParams.delete(parameter)
        if (url.href !== browser.location.href)
          browser.history.replaceState(browser.history.state, "", url)
      }
      if ((!handled && enabled.has(id)) || before !== browser?.location.href) scheduleSync()
    },
  })
  function sync() {
    if (!input.signal.aborted)
      session.root.setRequested(contextRequest(contract, input, browserUrl()))
  }
  function scheduleSync() {
    if (syncPending) return
    syncPending = true
    queueMicrotask(() => {
      syncPending = false
      sync()
    })
  }
  function activate() {
    if (active || input.signal.aborted) return
    active = true
    if (input.defer) sync()
    browser?.addEventListener("popstate", sync, { signal: input.signal })
  }
  if (!input.defer) activate()
  return {
    ...session,
    activate,
    sync: scheduleSync,
    request: () => contextRequest(contract, input, browserUrl()),
  }
}

export { contextParameter } from "./context-url.js"

export function contextChoice(
  context: ContextController,
  key: string,
): import("./choices.js").ChoiceSource {
  return {
    current() {
      const value = context.get(key)
      return typeof value === "string" ? value : undefined
    },
    available: (value) =>
      (context.options(key)?.includes(value) ?? false) &&
      (context.canSet?.(key) !== false || context.get(key) === value),
    select(value) {
      if (context.canSet?.(key) !== false) context.set(key, value)
    },
    subscribe: (listener) => context.subscribe(key, listener),
  }
}

export function observeBoundCase(
  context: ContextController,
  when: Readonly<Record<string, string>>,
  publish: (active: boolean) => void,
) {
  const entries = Object.entries(when)
  return context.observe(
    (read) => entries.every(([key, value]) => read.get(key) === value),
    publish,
  )
}

export function variantContextKeys(variants: readonly { context: Record<string, string> }[]) {
  return [...new Set(variants.flatMap((variant) => Object.keys(variant.context)))]
}

export type DocsRequestPreferences = Pick<
  Parameters<typeof createRequestContextSnapshot>[1],
  "namespace" | "account" | "adapters" | "migrations"
>

export function createPageContextPresenter(manifest: Manifest, base = manifest.basePath ?? "") {
  let registry: ReturnType<typeof createDimensionInspector>["registry"] | undefined
  return async (
    identity: Identity,
    contract: PublishedContext | undefined,
    {
      request,
      preferences,
      restricted,
    }: { request?: Request; preferences?: DocsRequestPreferences; restricted?: boolean } = {},
  ) => {
    if (!contract) return
    registry ??= createDimensionInspector(manifest).registry
    const axes = registry.definitions(identity)
    const bindings = contextDimensionBindings(contract, axes)
    const urlKeys = Object.entries(contract.dimensionBindings ?? {}).flatMap(([key, id]) =>
      axes.some((axis) => axis.id === id && axis.url !== false) ? [key] : [],
    )
    const projectId =
      !restricted || preferences?.account !== undefined ? manifest.persistenceId : undefined
    const adapterIds = new Set(["cookie", ...(preferences?.adapters?.map(({ id }) => id) ?? [])])
    const personalized =
      !!projectId &&
      contract.keys.some((key) => {
        const policy = bindings[key.id]?.policy ?? key.persistence
        return (
          policy !== undefined &&
          !contract.locked?.includes(key.id) &&
          adapterIds.has(typeof policy === "string" ? policy : policy.adapter)
        )
      })
    const inputs = {
      identity: { scope: identity.scope, document: identity },
      edition: identity.dimensions,
      bindings,
      urlKeys,
      url: request && new URL(request.url),
    }
    const snapshot =
      request &&
      (personalized && projectId
        ? await createRequestContextSnapshot(contract, {
            ...inputs,
            ...preferences,
            projectId,
            signal: request.signal,
            cookie: request.headers.get("cookie") ?? undefined,
          })
        : await createContextSnapshot(contract, inputs))
    return {
      context: contract,
      contextSnapshot: snapshot,
      contextBindings: bindings,
      contextUrlKeys: urlKeys,
      personalized: !!request && personalized,
      persistence: projectId
        ? {
            projectId,
            namespace: preferences?.namespace,
            account: preferences?.account,
          }
        : undefined,
    }
  }
}
