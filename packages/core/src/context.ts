import { DocsError } from "@docs-sdk-dev/reader"
import {
  isContentTree,
  type ContentTree,
  type JsonValue,
  type Arguments,
  type DocumentStateDerivations,
  isDocumentStateDerivations,
} from "@docs-sdk-dev/reader/content-schema"

import {
  createContextStore,
  type ContextKey,
  type ContextController,
  type ContextRead,
  type DerivedContextKey,
  type PublishedPersistencePolicy,
  validPersistencePolicy,
} from "@docs-sdk-dev/reader"
export {
  createContextStore,
  defineContextKey,
  defineDerivedContext,
  type ContextDefinition,
  type ContextKey,
  type ContextScope,
  type ContextController,
  type ContextScopeIdentity,
  type ContextScopeOptions,
  type ContextStoreOptions,
  type ContextPersistenceBinding,
  createPersistenceRuntime,
  definePersistenceAdapter,
  type PersistenceAdapter,
  type PersistenceAdapterContext,
  type PersistenceAdapterId,
  type PersistenceMigration,
  type PersistenceOptions,
  type PersistencePolicy,
  type PersistenceRuntime,
  type PersistenceRuntimeOptions,
  type PersistenceDiagnostic,
  type PersistenceSnapshot,
  type PublishedPersistencePolicy,
  type ContextRead,
  type DerivedContextKey,
} from "@docs-sdk-dev/reader"
type Json = JsonValue
type Key<T extends Json> = ContextKey<T> | DerivedContextKey<T>

/** Use the ordinary Context graph for instance-local values and read-only derived fields. */
export function createDocumentStateStore(
  state: Arguments = {},
  derived?: DocumentStateDerivations,
) {
  if (derived !== undefined && !isDocumentStateDerivations(derived))
    throw new DocsError("DOCS_CONTEXT_INVALID", "Derived State requires state references.")
  const definitions: (ContextKey | DerivedContextKey)[] = Object.entries(state).map(
    ([id, seed]) => ({ id, default: seed }),
  )
  for (const [id, reference] of Object.entries(derived ?? {})) {
    const [, key, ...path] = reference.split(".")
    definitions.push({
      id,
      dependencies: [key!],
      compute({ get }) {
        let value = get(key!)
        for (const part of path) {
          if (value === null || typeof value !== "object" || !Object.hasOwn(value, part))
            return null
          value = (Array.isArray(value) ? value[Number(part)] : value[part]) ?? null
        }
        return value
      },
    })
  }
  return createContextStore(definitions)
}

export function initialDocumentState(
  state: Arguments | undefined,
  derived?: DocumentStateDerivations,
) {
  if (!derived) return state
  const store = createDocumentStateStore(state, derived)
  try {
    return {
      ...state,
      ...Object.fromEntries(Object.keys(derived).map((key) => [key, store.get(key)])),
    }
  } finally {
    store.dispose()
  }
}

/** Serializable contract explicitly published by a Site host for trusted, direct-DOM content. */
export interface PublishedContext {
  /** Placement locks supplied by the compiler. */
  locked?: readonly string[]
  /** Explicit aliases to finite semantic dimensions in this publication. */
  dimensionBindings?: Readonly<Record<string, string>>
  /** Portable validation inputs for the bound dimensions visible at this document. */
  dimensionSelection?: {
    policy?: import("@docs-sdk-dev/reader").ContextPolicy
    names: Readonly<Record<string, string>>
    edition: Readonly<Record<string, string>>
  }
  keys: readonly (Omit<ContextKey, "validate" | "persistence"> & {
    persistence?: PublishedPersistencePolicy
  })[]
  grants: Readonly<
    Record<
      string,
      {
        read: readonly string[]
        write?: readonly string[]
        scope?: { values?: Record<string, Json>; locked?: readonly string[] }
      }
    >
  >
}

export interface ContextDeclaration {
  keys: readonly ContextKey[]
  grants?: PublishedContext["grants"]
  /** Grant access to existing project dimensions without declaring Context keys for them. */
  dimensions?: readonly string[]
}

export function defineContext(input: ContextDeclaration): PublishedContext {
  const { keys, grants = {}, dimensions = [] } = input
  const store = createContextStore(keys)
  store.dispose()
  const publishedKeys = keys.map(({ validate, persistence, ...key }) => {
    if (persistence !== undefined && !validPersistencePolicy(persistence, true))
      throw new DocsError(
        "DOCS_CONTEXT_INVALID",
        "Published persistence requires a named migration supplied by the host.",
        { field: key.id },
      )
    if (validate && !key.values)
      throw new DocsError(
        "DOCS_CONTEXT_INVALID",
        "Published custom validation needs a finite portable value set.",
        { field: key.id },
      )
    return {
      ...key,
      ...(validate && { values: key.values!.filter(validate) }),
      ...(persistence !== undefined && { persistence: persistence as PublishedPersistencePolicy }),
    }
  })
  const known = new Set([...publishedKeys.map(({ id }) => id), ...dimensions])
  for (const [component, grant] of Object.entries(grants)) {
    for (const id of [
      ...grant.read,
      ...(grant.write ?? []),
      ...(grant.scope?.locked ?? []),
      ...Object.keys(grant.scope?.values ?? {}),
    ]) {
      if (!known.has(id))
        throw new DocsError("DOCS_CONTEXT_INVALID", "Unknown granted or scoped context key.", {
          source: component,
          field: id,
        })
    }
  }
  return { keys: publishedKeys, grants }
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
    set(value: T) {
      controller.set(key, value)
    },
    reset() {
      controller.reset(key)
    },
  }
}

type ReadContext = ContextRead & Pick<ContextController, "options">
export type CallbackRead = (reference: import("./values.js").ValueReference) => JsonValue
export type ContentCallbackHost = ReadContext & { context: ReadContext; read: CallbackRead }
export function dynamicContent(build: (host: ContentCallbackHost) => ContentTree) {
  const read = (context: ReadContext, resolve?: CallbackRead) => {
    const readable = { get: context.get, options: context.options }
    const tree = build({
      ...readable,
      context: readable,
      read:
        resolve ??
        ((ref) => {
          if (ref.kind === "context" && !ref.select) return context.get(ref.key)
          throw new DocsError(
            "DOCS_VALUE_MISSING",
            "A host value resolver is required for " + ref.kind + "." + ref.key,
          )
        }),
    })
    if (!isContentTree(tree))
      throw new DocsError(
        "DOCS_CONTENT_INVALID",
        "Dynamic content must return a semantic content tree.",
      )
    return tree
  }
  return {
    dynamicBody: read,
    read,
    subscribe(
      context: ContextController,
      publish: (tree: ContentTree) => void,
      resolve?: CallbackRead,
    ) {
      return context.observe((effective) => read(effective, resolve), publish)
    },
  }
}
