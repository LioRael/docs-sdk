import { isJsonValue, type JsonValue } from "./content-schema.js"
import type { Identity } from "./model.js"

type Awaitable<T> = T | PromiseLike<T>
/** Project IDs may also use an installed package's scoped npm name. */
export function validPersistenceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    /^(?:[a-zA-Z0-9][a-zA-Z0-9._/-]*|@[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*)$/.test(
      value,
    )
  )
}

export type PersistenceAdapterId = "memory" | "local" | "session" | "cookie" | (string & {})
export type PersistenceMigration<T extends JsonValue = JsonValue> = (
  value: unknown,
  fromVersion: number,
) => Awaitable<T | undefined>

export interface PersistenceOptions<Migration = string> {
  adapter: PersistenceAdapterId
  sync?: boolean
  version?: number
  migrate?: Migration
  /** Time to live in milliseconds, measured from the last explicit selection. */
  expiration?: number
}
export type PublishedPersistencePolicy = PersistenceAdapterId | PersistenceOptions
export type PersistencePolicy<T extends JsonValue = JsonValue> =
  PersistenceAdapterId | PersistenceOptions<string | PersistenceMigration<T>>

export function validPersistencePolicy(
  policy: unknown,
  portable = false,
): policy is PersistencePolicy {
  if (typeof policy === "string") return !!policy.trim()
  if (!policy || typeof policy !== "object" || Array.isArray(policy)) return false
  const { adapter, sync, version, migrate, expiration } = policy as PersistenceOptions<unknown>
  return (
    Object.keys(policy).every((key) =>
      ["adapter", "sync", "version", "migrate", "expiration"].includes(key),
    ) &&
    typeof adapter === "string" &&
    !!adapter.trim() &&
    (sync === undefined || typeof sync === "boolean") &&
    (version === undefined || (Number.isSafeInteger(version) && version > 0)) &&
    (migrate === undefined ||
      (typeof migrate === "string" && !!migrate.trim()) ||
      (!portable && typeof migrate === "function")) &&
    (expiration === undefined || (Number.isSafeInteger(expiration) && expiration > 0))
  )
}

export type ContextScopeKind = "project" | "scope" | "document" | "section" | "example"
export interface ContextScopeIdentity {
  scope?: string
  document?: Identity
  section?: string
  example?: string
}
export interface PersistenceLegacyKey {
  kind: "context" | "dimension"
  id: string
}
export interface PersistenceAdapterContext {
  signal: AbortSignal
}
export interface PersistenceAdapter<Id extends string = string> {
  id: Id
  read(key: string, context: PersistenceAdapterContext): Awaitable<string | undefined>
  write(key: string, record: string, context: PersistenceAdapterContext): Awaitable<void>
  remove(key: string, context: PersistenceAdapterContext): Awaitable<void>
  subscribe?(key: string, invalidate: () => void): () => void
  readLegacy?(
    key: PersistenceLegacyKey,
    context: PersistenceAdapterContext,
  ): Awaitable<string | undefined>
  removeLegacy?(key: PersistenceLegacyKey, context: PersistenceAdapterContext): Awaitable<void>
}
export function definePersistenceAdapter<const Id extends string>(
  adapter: PersistenceAdapter<Id>,
): PersistenceAdapter<Id> {
  return adapter
}

/** Serialized, validated preference records for the initial server and client render. */
export type PersistenceSnapshot = Readonly<Record<string, string>>
export interface PersistenceDiagnostic {
  code: "unknown-adapter" | "missing-identity" | "invalid-record" | "migration" | "adapter"
  key: string
  adapter?: string
  cause?: unknown
}
export interface PersistenceRuntimeOptions {
  projectId: string
  namespace?: string
  account?: string
  adapters?: readonly PersistenceAdapter[]
  migrations?: Readonly<Record<string, PersistenceMigration>>
  initial?: PersistenceSnapshot
  defer?: boolean
  onError?(diagnostic: PersistenceDiagnostic): void
  now?(): number
}
export interface ContextPersistenceBinding {
  id: string
  scope?: ContextScopeKind
  identity?: ContextScopeIdentity
  legacy?: readonly PersistenceLegacyKey[]
  policy?: PublishedPersistencePolicy
}
type Binding = Omit<ContextPersistenceBinding, "policy"> & {
  policy?: PersistencePolicy
  validate(value: JsonValue): JsonValue
}
interface PreferenceRecord {
  version: number
  value: JsonValue
  expiresAt?: number
}

export function contextScopeAddress(kind: ContextScopeKind, identity?: ContextScopeIdentity) {
  if (kind === "project") return ["project"]
  const scope = identity?.scope ?? identity?.document?.scope
  if (!scope || (identity?.document && identity.document.scope !== scope)) return
  if (kind === "scope") return ["scope", scope]
  const document = identity?.document?.id
  if (!document) return
  if (kind === "document") return ["document", scope, document]
  if (kind === "section")
    return identity.section ? ["section", scope, document, identity.section] : undefined
  return identity.example
    ? ["example", scope, document, identity.section ?? null, identity.example]
    : undefined
}

function decode(raw: string): PreferenceRecord {
  const record: unknown = JSON.parse(raw)
  if (!record || typeof record !== "object" || Array.isArray(record))
    throw new TypeError("Invalid persistence record.")
  const { version, value, expiresAt } = record as PreferenceRecord
  if (
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !isJsonValue(value) ||
    (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt < 0))
  )
    throw new TypeError("Invalid persistence record.")
  return { version, value, expiresAt }
}

function pending<T>(result: Awaitable<T>): result is PromiseLike<T> {
  return !!result && typeof (result as PromiseLike<T>).then === "function"
}

export interface PersistenceSlot {
  value(): JsonValue | undefined
  persisted(): JsonValue | undefined
  record(): readonly [key: string, record: string] | undefined
  set(value: JsonValue | undefined): boolean
  subscribe(listener: () => void): () => void
}

export function createPersistenceRuntime(options: PersistenceRuntimeOptions) {
  if (!validPersistenceId(options.projectId))
    throw new TypeError("Persistence requires a valid, stable project ID.")
  const adapters = new Map<string, PersistenceAdapter>()
  const memory = new Map<string, string>()
  for (const adapter of options.adapters ?? []) {
    if (!adapter.id.trim() || adapters.has(adapter.id))
      throw new TypeError("Invalid or duplicate persistence adapter: " + adapter.id)
    adapters.set(adapter.id, adapter)
  }
  if (!adapters.has("memory"))
    adapters.set(
      "memory",
      definePersistenceAdapter({
        id: "memory",
        read: (key) => memory.get(key),
        write(key, value) {
          memory.set(key, value)
        },
        remove(key) {
          memory.delete(key)
        },
      }),
    )
  const slots = new Map<string, ReturnType<typeof channel>>()
  const now = options.now ?? Date.now
  let ready = !options.defer
  let disposed = false
  let depth = 0
  const notifications = new Set<() => void>()
  function batch(work: () => void) {
    depth++
    try {
      work()
    } finally {
      if (--depth === 0) {
        const pending = [...notifications]
        notifications.clear()
        for (const listener of pending) listener()
      }
    }
  }
  function report(info: PersistenceDiagnostic) {
    try {
      options.onError?.(info)
    } catch {
      /* Diagnostics must not disrupt reading. */
    }
  }

  function channel(key: string, binding: Binding, durable: boolean) {
    const policy = typeof binding.policy === "string" ? { adapter: binding.policy } : binding.policy
    const adapter = durable && policy ? adapters.get(policy.adapter) : undefined
    const version = policy?.version ?? 1
    const controller = new AbortController()
    const context = { signal: controller.signal }
    const listeners = new Set<() => void>()
    const validate = binding.validate
    const legacy =
      options.account === undefined && options.namespace === undefined ? (binding.legacy ?? []) : []
    let selected: PreferenceRecord | undefined
    let remembered: PreferenceRecord | undefined
    let loaded = false
    let generation = 0
    let read: Promise<void> | undefined
    let writes: Promise<void> | undefined
    let unsubscribe: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const diagnose = (code: PersistenceDiagnostic["code"], cause?: unknown) =>
      report({ code, adapter: policy?.adapter, key, cause })
    if (durable && policy && !adapter) diagnose("unknown-adapter")
    const current = (epoch: number) => !disposed && epoch === generation
    const fresh = (record?: PreferenceRecord) =>
      record && (record.expiresAt === undefined || record.expiresAt > now()) ? record : undefined
    const value = () => fresh(selected ?? remembered)?.value
    function scheduleExpiration() {
      clearTimeout(timer)
      timer = undefined
      const record = fresh(selected ?? remembered)
      if (!listeners.size || record?.expiresAt === undefined) return
      const previous = record.value
      timer = setTimeout(
        () => {
          if (!fresh(record)) publish(previous)
          else scheduleExpiration()
        },
        Math.min(record.expiresAt - now(), 2_147_483_647),
      )
      if (typeof timer === "object" && "unref" in timer) timer.unref()
    }
    function publish(previous: JsonValue | undefined) {
      scheduleExpiration()
      if (!Object.is(previous, value()) && JSON.stringify(previous) !== JSON.stringify(value()))
        for (const listener of [...listeners]) {
          if (depth) notifications.add(listener)
          else listener()
        }
    }

    const snapshot = options.initial?.[key]
    if (snapshot !== undefined && durable && policy) {
      try {
        const record = fresh(decode(snapshot))
        if (record?.version === version) remembered = { ...record, value: validate(record.value) }
      } catch (cause) {
        diagnose("invalid-record", cause)
      }
    }

    function attempt<T>(
      run: () => Awaitable<T>,
      accept: (value: T) => Awaitable<void> = () => {},
      failed: (cause: unknown) => void = (cause) => diagnose("adapter", cause),
    ): void | Promise<void> {
      try {
        const result = run()
        if (pending(result)) return Promise.resolve(result).then(accept).catch(failed)
        const applied = accept(result)
        if (pending(applied)) return Promise.resolve(applied).catch(failed)
      } catch (cause) {
        failed(cause)
      }
    }

    function persist(
      record: PreferenceRecord | undefined,
      epoch: number,
      source?: PersistenceLegacyKey,
    ) {
      if (!adapter) return
      const run = () => {
        if (!current(epoch)) return
        return attempt(
          () =>
            record
              ? adapter.write(key, JSON.stringify(record), context)
              : adapter.remove(key, context),
          () => {
            if (!current(epoch)) return
            remembered = record
            if (!adapter.removeLegacy) return
            if (source) return adapter.removeLegacy(source, context)
            if (!record && legacy.length)
              return Promise.all(legacy.map((key) => adapter.removeLegacy!(key, context))).then(
                () => {},
              )
          },
        )
      }
      const task = writes ? writes.then(run) : run()
      if (task) {
        const done = task.finally(() => {
          if (writes === done) writes = undefined
        })
        writes = done
      }
    }

    function restore(force = false): Promise<void> | undefined {
      if (disposed || !adapter || !ready || (loaded && !force)) return read
      if (writes) {
        const waiting = generation
        return writes.then(() => {
          if (current(waiting)) return restore(force)
        })
      }
      loaded = true
      const epoch = ++generation
      function accept(record?: PreferenceRecord) {
        if (!current(epoch)) return
        const previous = value()
        selected = undefined
        remembered = record
        publish(previous)
      }
      function restoreRecord(record: PreferenceRecord, source?: PersistenceLegacyKey) {
        if (!current(epoch)) return
        if (!fresh(record)) {
          accept()
          return
        }
        const apply = (next: JsonValue | undefined) => {
          if (!current(epoch)) return
          if (next === undefined) return accept()
          try {
            const valid = { ...record, version, value: validate(next) }
            accept(valid)
            if (source || record.version !== version) persist(valid, epoch, source)
          } catch (cause) {
            diagnose("invalid-record", cause)
            accept()
          }
        }
        if (record.version === version) return apply(record.value)
        if (record.version > version) return accept()
        const migrate =
          typeof policy?.migrate === "string"
            ? Object.hasOwn(options.migrations ?? {}, policy.migrate)
              ? options.migrations?.[policy.migrate]
              : undefined
            : policy?.migrate
        if (!migrate) {
          if (policy?.migrate) diagnose("migration")
          return accept()
        }
        return attempt(
          () => migrate(record.value, record.version),
          apply,
          (cause) => {
            diagnose("migration", cause)
            accept()
          },
        )
      }
      function readLegacy(index: number): void | Promise<void> {
        const source = legacy[index]
        if (!current(epoch) || !source || !adapter?.readLegacy) return accept()
        return attempt(
          () => adapter.readLegacy!(source, context),
          (raw) => {
            if (raw === undefined) return readLegacy(index + 1)
            try {
              const value: unknown = source.kind === "dimension" ? raw : JSON.parse(raw)
              if (!isJsonValue(value)) throw new TypeError("Invalid legacy persistence value.")
              return restoreRecord({ version: 1, value, ...expiry() }, source)
            } catch (cause) {
              diagnose("invalid-record", cause)
              return readLegacy(index + 1)
            }
          },
        )
      }
      function run() {
        if (!adapter || !current(epoch)) return
        return attempt(
          () => adapter.read(key, context),
          (raw) => {
            if (!current(epoch)) return
            if (raw === undefined) return force ? accept() : readLegacy(0)
            try {
              return restoreRecord(decode(raw))
            } catch (cause) {
              diagnose("invalid-record", cause)
              accept()
            }
          },
        )
      }
      const task = run()
      if (task) {
        const done = task.finally(() => {
          if (read === done) read = undefined
        })
        read = done
      }
      return read
    }

    function expiry() {
      return policy?.expiration === undefined ? {} : { expiresAt: now() + policy.expiration }
    }
    const slot: PersistenceSlot = {
      value,
      persisted: () => fresh(remembered)?.value,
      record() {
        const record = fresh(remembered)
        return record ? [key, JSON.stringify(record)] : undefined
      },
      set(next) {
        if (disposed) return false
        const previous = value()
        const record =
          next === undefined ? undefined : { version, value: validate(next), ...expiry() }
        if (
          record &&
          fresh(selected ?? remembered) &&
          Object.is(previous, record.value) &&
          record.expiresAt === (selected ?? remembered)?.expiresAt &&
          !writes &&
          !read &&
          (adapter === undefined || Object.is(fresh(remembered)?.value, record.value))
        )
          return false
        const epoch = ++generation
        loaded = true
        selected = record
        if (record === undefined) remembered = undefined
        persist(record, epoch)
        publish(previous)
        return !Object.is(previous, value())
      },
      subscribe(listener) {
        listeners.add(listener)
        scheduleExpiration()
        try {
          if (listeners.size === 1 && ready && policy?.sync && adapter?.subscribe)
            unsubscribe = adapter.subscribe(key, () => {
              void restore(true)
            })
        } catch (cause) {
          diagnose("adapter", cause)
        }
        return () => {
          listeners.delete(listener)
          if (!listeners.size) stop()
        }
      },
    }
    function stop() {
      clearTimeout(timer)
      timer = undefined
      try {
        unsubscribe?.()
      } catch (cause) {
        diagnose("adapter", cause)
      }
      unsubscribe = undefined
    }
    return {
      slot,
      restore() {
        try {
          if (!unsubscribe && listeners.size && policy?.sync && adapter?.subscribe)
            unsubscribe = adapter.subscribe(key, () => {
              void restore(true)
            })
        } catch (cause) {
          diagnose("adapter", cause)
        }
        return restore()
      },
      dispose() {
        controller.abort()
        stop()
        listeners.clear()
      },
    }
  }

  return {
    batch,
    bind(binding: Binding): PersistenceSlot {
      const placement = contextScopeAddress(binding.scope ?? "project", binding.identity)
      if (!placement) {
        if (binding.policy) report({ code: "missing-identity", key: binding.id })
        return channel(binding.id, binding, false).slot
      }
      const key =
        "docs:v1:" +
        JSON.stringify([
          options.projectId,
          options.namespace ?? null,
          options.account ?? null,
          placement,
          binding.id,
        ])
      let entry = slots.get(key)
      if (!entry) {
        entry = channel(key, binding, true)
        slots.set(key, entry)
        if (ready) void entry.restore()
      }
      return entry.slot
    },
    async restore() {
      if (disposed) return
      ready = true
      await Promise.all([...slots.values()].map((entry) => entry.restore()))
    },
    snapshot(): PersistenceSnapshot {
      return Object.fromEntries(
        [...slots.values()].flatMap(({ slot }) => {
          const record = slot.record()
          return record ? [record] : []
        }),
      )
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const entry of slots.values()) entry.dispose()
      slots.clear()
      memory.clear()
    },
  }
}
export type PersistenceRuntime = ReturnType<typeof createPersistenceRuntime>
