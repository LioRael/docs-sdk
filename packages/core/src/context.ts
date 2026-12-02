import { DocsError, defineContext as readingPreferences, type ReadingPreferences, type DimensionDefinitions } from "@docs-sdk-dev/reader"
import { isContentTree, type ContentTree, type JsonValue } from "@docs-sdk-dev/reader/content-schema"

type Json = JsonValue
export interface ContextKey<T extends Json = Json> {
  id: string
  default: T
  values?: readonly T[]
  writable?: boolean
  scope?: "project" | "document" | "section" | "example"
  validate?: (value: unknown) => boolean
  /** Disable URL synchronization for this key on a Site host. */
  url?: boolean
  persistence?: string
}
export interface DerivedContextKey<T extends Json = Json> {
  id: string
  dependencies: readonly string[]
  compute(read: ContextRead): T
}
export type ContextDefinition = ContextKey | DerivedContextKey
type Key<T extends Json> = ContextKey<T> | DerivedContextKey<T>
type Widen<T> = T extends number ? number : T extends string ? string : T extends boolean ? boolean : T
export function defineContextKey<const T extends Json>(definition: ContextKey<T> & { values: readonly T[] }): ContextKey<T>
export function defineContextKey<T extends Json>(definition: ContextKey<T>): ContextKey<Widen<T>>
export function defineContextKey(definition: ContextKey): ContextKey { return definition }
export function defineDerivedContext<T extends Json>(definition: DerivedContextKey<T>): DerivedContextKey<T> { return definition }

export interface ContextRead {
  get<T extends Json>(key: Key<T>): T
  get(id: string): Json
}
export interface ContextController extends ContextRead {
  options(id: string): readonly Json[] | undefined
  /** Track the keys actually read during pure computation, including conditional dependencies. */
  observe<T>(derive: (context: ContextRead & Pick<ContextController, "options">) => T, publish: (value: T) => void): () => void
  set<T extends Json>(key: Key<T>, value: NoInfer<T>): void
  set(id: string, value: Json): void
  update<T extends Json>(key: Key<T>, update: (previous: T) => T): void
  subscribe<T extends Json>(key: Key<T>, listener: (value: T) => void): () => void
  subscribe(key: string, listener: (value: Json) => void): () => void
  reset(key: string | ContextDefinition): void
  batch(work: () => void): void
}
export interface ContextScope extends ContextController {
  scope(options?: { values?: Record<string, Json>; locked?: readonly string[] }): ContextScope
  bridge(access: { read: readonly string[]; write?: readonly string[] }): ContextController
  dispose(): void
}
export interface ContextStorage {
  read(key: string): Json | undefined
  write(key: string, value: Json | undefined): void
}

function fail(code: string, id: string): never {
  throw new DocsError("DOCS_CONTEXT_" + code, "Context " + code.toLowerCase().replaceAll("_", " ") + ": " + id, { field: id })
}
function name(key: string | ContextDefinition) { return typeof key === "string" ? key : key.id }

// Clone at the host boundary so a consumer cannot mutate a snapshot without validation/notification.
function snapshot(value: Json): Json {
  if (value === null || typeof value === "boolean" || typeof value === "string" || typeof value === "number" && Number.isFinite(value)) return value
  if (Array.isArray(value)) return Object.freeze(value.map(snapshot)) as Json[]
  if (!value || typeof value !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail("INVALID_VALUE", "non-JSON value")
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item)])))
}

export function createContextStore(definitions: readonly ContextDefinition[], options: {
  values?: Record<string, Json>; storage?: Record<string, ContextStorage>
} = {}): ContextScope {
  const registry = new Map<string, ContextDefinition>()
  const defaults = new Map<string, Json>()
  const observers = new Set<() => void>()
  let journal: (() => void)[] | undefined
  let effects = new Map<string, () => void>()
  let computing = 0
  let notifying = false
  function definition(id: string) { return registry.get(id) ?? fail("UNKNOWN_KEY", id) }
  function validate(key: ContextKey, value: Json) {
    if (key.validate ? !key.validate(value) : key.default !== null && (typeof value !== typeof key.default || Array.isArray(value) !== Array.isArray(key.default))) fail("INVALID_VALUE", key.id)
    if (key.values && !key.values.includes(value)) fail("INVALID_VALUE", key.id)
    return snapshot(value)
  }
  for (const key of definitions) {
    if (!key.id || registry.has(key.id)) fail("DUPLICATE_KEY", key.id)
    registry.set(key.id, key)
    if ("default" in key) defaults.set(key.id, validate(key, key.default))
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
    if (journal) { work(); return }
    journal = []
    try { work() }
    catch (error) { for (const undo of journal.reverse()) undo(); effects.clear(); throw error }
    finally { journal = undefined }
    const writes = effects
    effects = new Map()
    try { for (const persist of writes.values()) persist() }
    finally {
      notifying = true
      try { for (const notify of [...observers]) notify() }
      finally { notifying = false }
    }
  }
  function build(parent?: ContextScope, values: Record<string, Json> = {}, locks: readonly string[] = []): ContextScope {
    const local = new Map<string, Json>()
    const locked = new Set(locks)
    const cleanup = new Set<() => void>()
    const derived = new Map<string, { inputs: Json[]; output: Json }>()
    let disposed = false
    const active = () => { if (disposed) fail("DISPOSED", "scope") }
    for (const id of locks) definition(id)
    for (const [id, value] of Object.entries(values)) {
      const key = definition(id)
      if ("compute" in key) fail("READ_ONLY", id)
      local.set(id, validate(key, value))
    }
    const initial = new Map(local)
    function get(keyOrId: string | ContextDefinition): any {
      active()
      const id = name(keyOrId)
      const key = definition(id)
      if (!("compute" in key)) return local.has(id) ? local.get(id) : parent ? parent.get(id) : defaults.get(id)
      const inputs = key.dependencies.map(get)
      const cache = derived.get(id)
      if (cache && inputs.every((v, i) => Object.is(v, cache.inputs[i]))) return cache.output
      computing++
      try {
        const output = snapshot(key.compute({ get: (dep: any) => {
          const index = key.dependencies.indexOf(name(dep))
          return index < 0 ? fail("UNDECLARED_DEPENDENCY", name(dep)) : inputs[index]
        } }))
        derived.set(id, { inputs, output })
        return output
      } finally { computing-- }
    }
    function write(id: string, value: Json | undefined) {
      const key = definition(id)
      if ("compute" in key || key.writable === false || locked.has(id)) fail("READ_ONLY", id)
      const next = value === undefined ? initial.get(id) : validate(key, value)
      const previous = local.get(id)
      journal!.push(() => { if (previous === undefined) local.delete(id); else local.set(id, previous) })
      if (next === undefined) local.delete(id)
      else local.set(id, next)
      const storage = !parent && key.persistence && options.storage?.[key.persistence]
      if (storage) effects.set(id, () => storage.write(id, value === undefined ? undefined : next))
    }
    function controller(access?: { read: readonly string[]; write?: readonly string[] }): ContextController {
      function allowed(key: string | ContextDefinition, mode: "read" | "write") {
        active()
        const id = name(key)
        if (access && (!access.read.includes(id) || mode === "write" && !access.write?.includes(id))) fail("UNAUTHORIZED", id)
        return id
      }
      return {
        get(key: any) { return get(allowed(key, "read")) },
        options(key) { const spec = definition(allowed(key, "read")); return "values" in spec ? spec.values : undefined },
        set(key: any, value: Json) { const id = allowed(key, "write"); batch(() => write(id, value)) },
        update(key, update) { const id = allowed(key, "write"); batch(() => write(id, update(get(id)))) },
        reset(key) { const id = allowed(key, "write"); batch(() => write(id, undefined)) },
        batch,
        observe(derive, publish) {
          active()
          let dependencies = new Map<string, Json>()
          function evaluate() {
            const reads = new Map<string, Json>()
            const read = (key: ContextDefinition | string) => {
              const id = allowed(key, "read")
              const value = get(id)
              reads.set(id, value)
              return value
            }
            computing++
            let output
            try { output = derive({get: read, options: thisControllerOptions}) }
            finally { computing-- }
            dependencies = reads
            publish(output)
          }
          function thisControllerOptions(id: string) {
            const spec = definition(allowed(id, "read"))
            return "values" in spec ? spec.values : undefined
          }
          function notify() {
            if (observers.has(notify) && [...dependencies].some(([id, previous]) => !Object.is(get(id), previous))) evaluate()
          }
          evaluate()
          const stop = () => { observers.delete(notify); cleanup.delete(stop) }
          cleanup.add(stop); observers.add(notify)
          return stop
        },
        subscribe(key: any, listener: (value: any) => void) {
          const id = allowed(key, "read")
          let previous = get(id)
          function notify() {
            if (!observers.has(notify)) return
            const next = get(id)
            if (!Object.is(previous, next)) { previous = next; listener(next) }
          }
          const stop = () => { observers.delete(notify); cleanup.delete(stop) }
          cleanup.add(stop); observers.add(notify)
          return stop
        },
      }
    }
    const scope: ContextScope = {
      ...controller(), bridge: controller,
      scope(options) {
        active()
        // Locked values apply throughout their subtree.
        for (const id of Object.keys(options?.values ?? {})) if (locked.has(id)) fail("READ_ONLY", id)
        const child = build(scope, options?.values, [...locked, ...options?.locked ?? []])
        cleanup.add(child.dispose)
        return { ...child, dispose() { child.dispose(); cleanup.delete(child.dispose) } }
      },
      dispose() { disposed = true; for (const stop of cleanup) stop(); cleanup.clear(); derived.clear() },
    }
    return scope
  }
  const root = build(undefined, options.values)
  for (const key of definitions) {
    if ("default" in key && key.persistence && key.writable !== false) {
      const restored = options.storage?.[key.persistence]?.read(key.id)
      if (restored !== undefined) root.set(key.id, restored)
    }
  }
  return root
}

/** Serializable contract explicitly published by a Site host for trusted, direct-DOM content. */
export interface PublishedContext {
  keys: readonly Omit<ContextKey, "validate">[]
  grants: Readonly<Record<string, {
    read: readonly string[]; write?: readonly string[]
    scope?: { values?: Record<string, Json>; locked?: readonly string[] }
  }>>
}

export interface ContextDeclaration {
  keys: readonly ContextKey[]
  /** Only these finite, named choices participate in resource selection. */
  dimensions?: readonly (ContextKey | string)[]
  /** Reading choices reflected in shareable URLs are explicitly selected. */
  preferences?: readonly (ContextKey | string)[]
  grants?: PublishedContext["grants"]
}

export interface ProjectContext extends PublishedContext {
  dimensions: DimensionDefinitions
  preferences: ReadingPreferences
}

export function defineContext(declaration: ContextDeclaration): ProjectContext
export function defineContext<const Policy extends ReadingPreferences>(policy: Policy): Policy
export function defineContext(input: ContextDeclaration | ReadingPreferences): ProjectContext | ReadingPreferences {
  if (!Array.isArray(input.keys)) return readingPreferences(input as ReadingPreferences)
  const { keys, dimensions = [], preferences = [], grants = {} } = input as ContextDeclaration
  const store = createContextStore(keys)
  store.dispose()
  const publishedKeys = keys.map(({ validate, ...key }) => {
    if (validate && !key.values) throw new DocsError("DOCS_CONTEXT_INVALID", "Published custom validation needs a finite portable value set.", { field: key.id })
    return validate ? { ...key, values: key.values!.filter(validate) } : key
  })
  const byId = new Map(publishedKeys.map(key => [key.id, key]))
  function choices(selected: readonly (ContextKey | string)[]): ReadingPreferences {
    const result: Record<string, { values: string[]; default: string }> = Object.create(null)
    for (const entry of selected) {
      const id = typeof entry === "string" ? entry : entry.id
      const key = byId.get(id)
      if (!key || typeof key.default !== "string" || !key.values?.every((v): v is string => typeof v === "string") || Object.hasOwn(result, id))
        throw new DocsError("DOCS_CONTEXT_INVALID", "Expected a distinct key with declared string choices.", { field: id })
      result[id] = { values: [...key.values], default: key.default }
    }
    return readingPreferences(result)
  }
  for (const [component, grant] of Object.entries(grants)) {
    for (const id of [...grant.read, ...grant.write ?? [], ...grant.scope?.locked ?? [], ...Object.keys(grant.scope?.values ?? {})]) {
      if (!byId.has(id)) throw new DocsError("DOCS_CONTEXT_INVALID", "Unknown granted or scoped context key.", { source: component, field: id })
    }
  }
  return { keys: publishedKeys, grants, dimensions: choices(dimensions), preferences: choices(preferences) }
}

/** Shared Svelte-readable and React external-store binding. The originating controller enforces all writes. */
export function contextBinding<T extends Json>(controller: ContextController, key: Key<T>) {
  const getSnapshot = () => controller.get(key)
  return {
    getSnapshot,
    subscribe(listener: (value: T) => void) {
      listener(getSnapshot())
      return controller.subscribe(key, listener)
    },
    set(value: T) { controller.set(key, value) },
    reset() { controller.reset(key) },
  }
}

type ReadContext = ContextRead & Pick<ContextController, "options">
export type CallbackRead = (reference: import("./values.js").ValueReference) => JsonValue
export type ContentCallbackHost = ReadContext & { context: ReadContext; read: CallbackRead }
export function dynamicContent(build: (host: ContentCallbackHost) => ContentTree) {
  const read = (context: ReadContext, resolve?: CallbackRead) => {
    const readable = { get: context.get, options: context.options }
    const tree = build({ ...readable, context: readable, read: resolve ?? (ref => {
      if (ref.kind === "context" && !ref.select) return context.get(ref.key)
      throw new DocsError("DOCS_VALUE_MISSING", "A host value resolver is required for " + ref.kind + "." + ref.key)
    }) })
    if (!isContentTree(tree)) throw new DocsError("DOCS_CONTENT_INVALID", "Dynamic content must return a semantic content tree.")
    return tree
  }
  return {
    dynamicBody: read, read,
    subscribe(context: ContextController, publish: (tree: ContentTree) => void, resolve?: CallbackRead) {
      return context.observe(effective => read(effective, resolve), publish)
    },
  }
}
