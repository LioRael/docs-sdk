import { DocsError } from "./model.js"
import type { JsonValue } from "./content-schema.js"
import {
  contextScopeAddress,
  validPersistencePolicy,
  type ContextPersistenceBinding,
  type ContextScopeIdentity,
  type ContextScopeKind,
  type PersistencePolicy,
  type PersistenceRuntime,
  type PersistenceSlot,
  type PersistenceSnapshot,
  type PublishedPersistencePolicy,
} from "./persistence.js"

type Json = JsonValue
export interface ContextKey<T extends Json = Json> {
  id: string
  default: T
  values?: readonly T[]
  writable?: boolean
  scope?: ContextScopeKind
  validate?: (value: unknown) => boolean
  /** Disable URL synchronization for this key on a Site host. */
  url?: boolean
  persistence?: PersistencePolicy<T>
}
export interface DerivedContextKey<T extends Json = Json> {
  id: string
  dependencies: readonly string[]
  compute(read: ContextRead): T
}
export type ContextDefinition = ContextKey | DerivedContextKey
type Key<T extends Json> = ContextKey<T> | DerivedContextKey<T>
type Widen<T> = T extends number
  ? number
  : T extends string
    ? string
    : T extends boolean
      ? boolean
      : T
type PortableContextKey<T extends Json> = Omit<ContextKey<T>, "persistence"> & {
  persistence?: PublishedPersistencePolicy
}
export function defineContextKey<const T extends Json>(
  definition: PortableContextKey<T> & { values: readonly T[] },
): PortableContextKey<T>
export function defineContextKey<const T extends Json>(
  definition: ContextKey<T> & { values: readonly T[] },
): ContextKey<T>
export function defineContextKey<T extends Json>(
  definition: PortableContextKey<T>,
): PortableContextKey<Widen<T>>
export function defineContextKey<T extends Json>(definition: ContextKey<T>): ContextKey<Widen<T>>
export function defineContextKey(definition: ContextKey): ContextKey {
  return definition
}
export function defineDerivedContext<T extends Json>(
  definition: DerivedContextKey<T>,
): DerivedContextKey<T> {
  return definition
}

export interface ContextRead {
  get<T extends Json>(key: Key<T>): T
  get(id: string): Json
}
export interface ContextController extends ContextRead {
  options(id: string): readonly Json[] | undefined
  canSet?(id: string): boolean
  /** Track the keys actually read during pure computation, including conditional dependencies. */
  observe<T>(
    derive: (context: ContextRead & Pick<ContextController, "options">) => T,
    publish: (value: T) => void,
  ): () => void
  set<T extends Json>(key: Key<T>, value: NoInfer<T>): void
  set(id: string, value: Json): void
  update<T extends Json>(key: Key<T>, update: (previous: T) => T): void
  subscribe<T extends Json>(key: Key<T>, listener: (value: T) => void): () => void
  subscribe(key: string, listener: (value: Json) => void): () => void
  reset(key: string | ContextDefinition): void
  batch(work: () => void): void
}
export interface ContextScope extends ContextController {
  scope(options?: ContextScopeOptions): ContextScope
  /** Replace transient host input such as an explicit URL. Does not persist or signal a user selection. */
  setRequested(values: Record<string, Json>): void
  resolution(key: string | ContextDefinition): {
    requested: Json | undefined
    resolved: Json
    persisted: Json | undefined
  }
  subscribeResolution(keys: readonly string[], listener: () => void): () => void
  persistenceSnapshot(): PersistenceSnapshot
  bridge(access: { read: readonly string[]; write?: readonly string[] }): ContextController
  dispose(): void
}
export interface ContextScopeOptions {
  values?: Record<string, Json>
  locked?: readonly string[]
  identity?: ContextScopeIdentity
  /** Let an authorized placement write through inherited keys. Explicit overrides stay local. */
  inheritWrites?: boolean
  /** Allows a trusted grant to supply its own locked value within an inherited lock. */
  overrideLocks?: readonly string[]
}
export interface ContextStoreOptions extends ContextScopeOptions {
  requested?: Record<string, Json>
  persistence?: PersistenceRuntime
  bindings?: Readonly<Record<string, ContextPersistenceBinding>>
  resolveSelection?: {
    keys: ReadonlySet<string>
    resolve(raw: (id: string) => Json | undefined): {
      values: Readonly<Record<string, Json>>
      choices: Readonly<Record<string, readonly Json[]>>
    }
  }
  validateSelection?(
    id: string,
    value: Json | undefined,
    read: (id: string) => Json,
    identity?: ContextScopeIdentity,
  ): void
  onSelect?(id: string, value: Json | undefined): void
}
function fail(code: string, id: string): never {
  throw new DocsError(
    "DOCS_CONTEXT_" + code,
    "Context " + code.toLowerCase().replaceAll("_", " ") + ": " + id,
    { field: id },
  )
}
function name(key: string | ContextDefinition) {
  return typeof key === "string" ? key : key.id
}

// Clone at the host boundary so a consumer cannot mutate a snapshot without validation/notification.
function snapshot(value: Json): Json {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return value
  if (Array.isArray(value)) return Object.freeze(value.map(snapshot)) as Json[]
  if (
    !value ||
    typeof value !== "object" ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    fail("INVALID_VALUE", "non-JSON value")
  return Object.freeze(
    Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item)])),
  )
}

export function createContextStore(
  definitions: readonly ContextDefinition[],
  options: ContextStoreOptions = {},
): ContextScope {
  const registry = new Map<string, ContextDefinition>()
  const defaults = new Map<string, Json>()
  const observers = new Set<() => void>()
  const { persistence } = options
  let committing = false
  let journal: (() => void)[] | undefined
  let effects = new Map<string, () => void>()
  let selectionEffects = new Map<string, () => void>()
  let computing = 0
  let notifying = false
  function definition(id: string) {
    return registry.get(id) ?? fail("UNKNOWN_KEY", id)
  }
  function validate(key: ContextKey, value: Json) {
    if (
      key.validate
        ? !key.validate(value)
        : key.default !== null &&
          (typeof value !== typeof key.default ||
            Array.isArray(value) !== Array.isArray(key.default))
    )
      fail("INVALID_VALUE", key.id)
    if (key.values && !key.values.includes(value)) fail("INVALID_VALUE", key.id)
    return snapshot(value)
  }
  for (const key of definitions) {
    if (!key.id || registry.has(key.id)) fail("DUPLICATE_KEY", key.id)
    registry.set(key.id, key)
    if ("default" in key) {
      if (key.persistence !== undefined && !validPersistencePolicy(key.persistence))
        fail("INVALID_PERSISTENCE", key.id)
      defaults.set(key.id, validate(key, key.default))
    }
  }
  const checked = new Set<string>()
  function visit(id: string, path: Set<string>) {
    if (checked.has(id)) return
    if (path.has(id)) fail("CYCLE", [...path, id].join(" -> "))
    const key = definition(id)
    if ("compute" in key) for (const dep of key.dependencies) visit(dep, new Set([...path, id]))
    checked.add(id)
  }
  for (const id of registry.keys()) visit(id, new Set())
  function batch(work: () => void) {
    if (computing || notifying) fail("WRITE_DURING_READ", "batch")
    if (journal) {
      work()
      return
    }
    journal = []
    try {
      work()
    } catch (error) {
      for (const undo of journal.reverse()) undo()
      effects.clear()
      selectionEffects.clear()
      throw error
    } finally {
      journal = undefined
    }
    const writes = effects
    const actions = selectionEffects
    effects = new Map()
    selectionEffects = new Map()
    committing = true
    try {
      const commit = () => {
        for (const persist of writes.values()) persist()
      }
      if (persistence) persistence.batch(commit)
      else commit()
    } finally {
      committing = false
      notify()
    }
    for (const action of actions.values()) action()
  }
  function notify() {
    if (committing || notifying || journal) return
    notifying = true
    try {
      for (const observer of [...observers]) observer()
    } finally {
      notifying = false
    }
  }
  let nextScopeIndex = 0
  function build(
    parent?: ContextScope,
    values: Record<string, Json> = {},
    locks: readonly string[] = [],
    identity?: ContextScopeIdentity,
    parentIdentity?: ContextScopeIdentity,
    inheritWrites = false,
    parentSelection?: (id: string) => Json | undefined,
  ): ContextScope {
    const scopeIndex = nextScopeIndex++
    const local = new Map<string, Json>()
    const locked = new Set(locks)
    const cleanup = new Set<() => void>()
    const derived = new Map<string, { inputs: Json[]; output: Json }>()
    let disposed = false
    const active = () => {
      if (disposed) fail("DISPOSED", "scope")
    }
    for (const id of locks) definition(id)
    for (const [id, value] of Object.entries(values)) {
      const key = definition(id)
      if ("compute" in key) fail("READ_ONLY", id)
      local.set(id, validate(key, value))
    }
    const initial = new Map(local)
    let requested = new Map<string, Json>()
    const slots = new Map<string, PersistenceSlot>()
    const detached = new Set<string>()
    const pending = new Map<string, Json | undefined>()
    for (const key of definitions) {
      if (!("default" in key) || key.writable === false || locked.has(key.id)) continue
      const alias =
        options.bindings && Object.hasOwn(options.bindings, key.id)
          ? options.bindings[key.id]
          : undefined
      const kind = alias?.scope ?? key.scope ?? "project"
      if (parent) {
        const previousOwner = contextScopeAddress(kind, parentIdentity)
        const currentOwner = contextScopeAddress(kind, identity)
        if (!currentOwner && previousOwner) detached.add(key.id)
        if (
          !currentOwner ||
          initial.has(key.id) ||
          JSON.stringify(previousOwner) === JSON.stringify(currentOwner)
        )
          continue
        detached.add(key.id)
      }
      if (!persistence || (!key.persistence && !alias && !key.scope)) continue
      const slot = persistence.bind({
        id: alias?.id ?? key.id,
        scope: kind,
        identity: parent ? identity : (alias?.identity ?? identity),
        policy: alias?.policy ?? key.persistence,
        validate: (value) => validate(key, value),
      })
      slots.set(key.id, slot)
      cleanup.add(slot.subscribe(notify))
    }
    function replaceRequested(values: Record<string, Json>) {
      const next = new Map<string, Json>()
      for (const [id, value] of Object.entries(values)) {
        const key = definition(id)
        if ("compute" in key || locked.has(id)) continue
        try {
          next.set(id, validate(key, value))
        } catch {
          /* Ignore invalid external input. */
        }
      }
      requested = next
    }
    if (!parent && options.requested) replaceRequested(options.requested)
    const selection = options.resolveSelection
    function raw(id: string): Json | undefined {
      if (requested.has(id)) return requested.get(id)
      const chosen = pending.has(id) ? pending.get(id) : slots.get(id)?.value()
      if (chosen !== undefined) return chosen
      if (local.has(id)) return local.get(id)
      if (parentSelection && !slots.has(id) && !detached.has(id)) return parentSelection(id)
      if (locked.has(id)) return defaults.get(id)
    }
    const choices = (id: string) => {
      const spec = definition(id)
      return selection?.keys.has(id)
        ? (selection.resolve(raw).choices[id] ?? [])
        : "values" in spec
          ? spec.values
          : undefined
    }
    function get(keyOrId: string | ContextDefinition): Json {
      active()
      const id = name(keyOrId)
      const key = definition(id)
      if (!("compute" in key)) {
        if (selection?.keys.has(id)) return selection.resolve(raw).values[id] ?? null
        const selected = raw(id)
        if (selected !== undefined) return selected
        return parent && !slots.has(id) && !detached.has(id) ? parent.get(id) : defaults.get(id)!
      }
      const inputs = key.dependencies.map(get)
      const cache = derived.get(id)
      if (cache && inputs.every((v, i) => Object.is(v, cache.inputs[i]))) return cache.output
      computing++
      try {
        const output = snapshot(
          key.compute({
            get: <T extends Json>(dep: Key<T> | string) => {
              const index = key.dependencies.indexOf(name(dep))
              return index < 0 ? fail("UNDECLARED_DEPENDENCY", name(dep)) : (inputs[index] as T)
            },
          }),
        )
        derived.set(id, { inputs, output })
        return output
      } finally {
        computing--
      }
    }
    function write(id: string, value: Json | undefined) {
      const key = definition(id)
      if ("compute" in key || key.writable === false || locked.has(id)) fail("READ_ONLY", id)
      const slot = slots.get(id)
      if (parent && inheritWrites && !slot && !initial.has(id) && !detached.has(id)) {
        if (value === undefined) parent.reset(id)
        else parent.set(id, value)
        return
      }
      const next = value === undefined ? undefined : validate(key, value)
      if (
        next !== undefined &&
        selection?.keys.has(id) &&
        !selection.resolve((key) => (key === id ? next : raw(key))).choices[id]?.includes(next)
      )
        fail("UNAVAILABLE", id)
      options.validateSelection?.(id, next, get, identity)
      const previousRequest = requested.get(id)
      requested.delete(id)
      journal!.push(() => {
        if (previousRequest !== undefined) requested.set(id, previousRequest)
      })
      if (slot) {
        const hadPending = pending.has(id)
        const previousPending = pending.get(id)
        journal!.push(() => {
          if (hadPending) pending.set(id, previousPending)
          else pending.delete(id)
        })
        pending.set(id, next)
        effects.set(JSON.stringify([scopeIndex, id]), () => {
          pending.delete(id)
          slot.set(next)
        })
      } else {
        const previous = local.get(id)
        journal!.push(() => {
          if (previous === undefined) local.delete(id)
          else local.set(id, previous)
        })
        const effective = next === undefined ? initial.get(id) : next
        if (effective === undefined) local.delete(id)
        else local.set(id, effective)
      }
      if (!parent && options.onSelect) selectionEffects.set(id, () => options.onSelect?.(id, next))
    }
    function controller(access?: {
      read: readonly string[]
      write?: readonly string[]
    }): ContextController {
      function allowed(key: string | ContextDefinition, mode: "read" | "write") {
        active()
        const id = name(key)
        if (
          access &&
          (!access.read.includes(id) || (mode === "write" && !access.write?.includes(id)))
        )
          fail("UNAUTHORIZED", id)
        return id
      }
      return {
        get: ((key: string | ContextDefinition) =>
          get(allowed(key, "read"))) as ContextController["get"],
        options(key) {
          return choices(allowed(key, "read"))
        },
        canSet(id) {
          if (
            disposed ||
            locked.has(id) ||
            (access && (!access.read.includes(id) || !access.write?.includes(id)))
          )
            return false
          const key = registry.get(id)
          return (
            !!key &&
            !("compute" in key) &&
            key.writable !== false &&
            (!selection?.keys.has(id) || !!choices(id)?.length)
          )
        },
        set(key: string | ContextDefinition, value: Json) {
          const id = allowed(key, "write")
          batch(() => write(id, value))
        },
        update<T extends Json>(key: Key<T>, update: (previous: T) => T) {
          const id = allowed(key, "write")
          batch(() => write(id, update(get(id) as T)))
        },
        reset(key) {
          const id = allowed(key, "write")
          batch(() => write(id, undefined))
        },
        batch,
        observe(derive, publish) {
          active()
          let dependencies = new Map<string, Json>()
          let optionDependencies = new Map<string, readonly Json[] | undefined>()
          let optionReads = new Map<string, readonly Json[] | undefined>()
          function evaluate() {
            optionReads = new Map()
            const reads = new Map<string, Json>()
            const read = (key: ContextDefinition | string) => {
              const id = allowed(key, "read")
              const value = get(id)
              reads.set(id, value)
              return value
            }
            computing++
            let output
            try {
              output = derive({ get: read, options: thisControllerOptions })
            } finally {
              computing--
            }
            dependencies = reads
            optionDependencies = optionReads
            publish(output)
          }
          function thisControllerOptions(id: string) {
            const values = choices(allowed(id, "read"))
            optionReads.set(id, values)
            return values
          }
          function notify() {
            if (
              observers.has(notify) &&
              ([...dependencies].some(([id, previous]) => !Object.is(get(id), previous)) ||
                [...optionDependencies].some(([id, previous]) => {
                  const next = choices(id)
                  return (
                    next?.length !== previous?.length ||
                    next?.some((value, index) => !Object.is(value, previous?.[index]))
                  )
                }))
            )
              evaluate()
          }
          evaluate()
          const stop = () => {
            observers.delete(notify)
            cleanup.delete(stop)
          }
          cleanup.add(stop)
          observers.add(notify)
          return stop
        },
        subscribe(key: string | ContextDefinition, listener: (value: Json) => void) {
          const id = allowed(key, "read")
          let previous = get(id)
          function notify() {
            if (!observers.has(notify)) return
            const next = get(id)
            if (!Object.is(previous, next)) {
              previous = next
              listener(next)
            }
          }
          const stop = () => {
            observers.delete(notify)
            cleanup.delete(stop)
          }
          cleanup.add(stop)
          observers.add(notify)
          return stop
        },
      }
    }
    const scope: ContextScope = {
      ...controller(),
      bridge: controller,
      setRequested(values) {
        active()
        batch(() => {
          const previous = requested
          journal!.push(() => {
            requested = previous
          })
          replaceRequested(values)
        })
      },
      resolution(key) {
        const id = name(key)
        const slot = slots.get(id)
        const inherited =
          parent && !slot && !local.has(id) && !detached.has(id) ? parent.resolution(id) : undefined
        return {
          requested: requested.has(id)
            ? requested.get(id)
            : pending.has(id)
              ? pending.get(id)
              : slot
                ? slot.value()
                : inherited?.requested,
          resolved: get(id),
          persisted: slot ? slot.persisted() : inherited?.persisted,
        }
      },
      persistenceSnapshot() {
        active()
        return Object.fromEntries(
          [...slots.values()].flatMap((slot) => {
            const record = slot.record()
            return record ? [record] : []
          }),
        )
      },
      subscribeResolution(keys, listener) {
        active()
        const read = () => JSON.stringify(keys.map((key) => scope.resolution(key)))
        let previous = read()
        function update() {
          if (!observers.has(update)) return
          const next = read()
          if (next !== previous) {
            previous = next
            listener()
          }
        }
        const stop = () => {
          observers.delete(update)
          cleanup.delete(stop)
        }
        observers.add(update)
        cleanup.add(stop)
        return stop
      },
      scope(options) {
        active()
        // Locked values apply throughout their subtree.
        for (const id of Object.keys(options?.values ?? {}))
          if (
            locked.has(id) &&
            !(options?.locked?.includes(id) && options.overrideLocks?.includes(id))
          )
            fail("READ_ONLY", id)
        const placement = options?.identity
        const inherited = placement?.document
          ? { scope: placement.document.scope, ...placement }
          : placement?.scope && placement.scope !== identity?.scope
            ? placement
            : {
                ...identity,
                ...placement,
                ...(placement?.section && { example: placement.example }),
              }
        const child = build(
          scope,
          options?.values,
          [...locked, ...(options?.locked ?? [])],
          inherited,
          identity,
          options?.inheritWrites,
          raw,
        )
        cleanup.add(child.dispose)
        return {
          ...child,
          dispose() {
            child.dispose()
            cleanup.delete(child.dispose)
          },
        }
      },
      dispose() {
        disposed = true
        for (const stop of cleanup) stop()
        cleanup.clear()
        derived.clear()
      },
    }
    return scope
  }
  const identity = options.identity?.document
    ? { scope: options.identity.document.scope, ...options.identity }
    : options.identity
  const root = build(undefined, options.values, options.locked, identity)
  if (!options.persistence && persistence)
    return {
      ...root,
      dispose() {
        root.dispose()
        persistence.dispose()
      },
    }
  return root
}
