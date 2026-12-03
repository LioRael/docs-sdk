import {
  DocsError,
  defineContext as readingPreferences,
  type ReadingPreferences,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"
import {
  isContentTree,
  type ContentTree,
  type JsonValue,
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
  type ContextStorage,
  type ContextScopeIdentity,
  type ContextScopeOptions,
  type ContextStoreOptions,
  type ContextPersistenceBinding,
  createPersistenceRuntime,
  definePersistenceAdapter,
  type PersistenceAdapter,
  type PersistenceAdapterContext,
  type PersistenceAdapterId,
  type PersistenceLegacyKey,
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

/** Serializable contract explicitly published by a Site host for trusted, direct-DOM content. */
export interface PublishedContext {
  /** Placement locks supplied by the compiler. */
  locked?: readonly string[]
  /** Explicit aliases to finite semantic dimensions in this publication. */
  dimensionKeys?: readonly string[]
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
export function defineContext(
  input: ContextDeclaration | ReadingPreferences,
): ProjectContext | ReadingPreferences {
  if (!Array.isArray(input.keys)) return readingPreferences(input as ReadingPreferences)
  const { keys, dimensions = [], preferences = [], grants = {} } = input as ContextDeclaration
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
  const byId = new Map(publishedKeys.map((key) => [key.id, key]))
  function choices(selected: readonly (ContextKey | string)[]): ReadingPreferences {
    const result: Record<string, { values: string[]; default: string }> = Object.create(null)
    for (const entry of selected) {
      const id = typeof entry === "string" ? entry : entry.id
      const key = byId.get(id)
      if (
        !key ||
        typeof key.default !== "string" ||
        !key.values?.every((v): v is string => typeof v === "string") ||
        Object.hasOwn(result, id)
      )
        throw new DocsError(
          "DOCS_CONTEXT_INVALID",
          "Expected a distinct key with declared string choices.",
          { field: id },
        )
      result[id] = { values: [...key.values], default: key.default }
    }
    return readingPreferences(result)
  }
  for (const [component, grant] of Object.entries(grants)) {
    for (const id of [
      ...grant.read,
      ...(grant.write ?? []),
      ...(grant.scope?.locked ?? []),
      ...Object.keys(grant.scope?.values ?? {}),
    ]) {
      if (!byId.has(id))
        throw new DocsError("DOCS_CONTEXT_INVALID", "Unknown granted or scoped context key.", {
          source: component,
          field: id,
        })
    }
  }
  const dimensionChoices = choices(dimensions)
  const readingChoices = choices(preferences)
  const bound = [...new Set([...Object.keys(dimensionChoices), ...Object.keys(readingChoices)])]
  return {
    keys: publishedKeys,
    ...(bound.length && { dimensionKeys: bound }),
    grants,
    dimensions: Object.fromEntries(
      Object.entries(dimensionChoices).map(([id, choice]) => [
        id,
        {
          kind: "preference" as const,
          ...choice,
          contextKey: id,
          persistence: byId.get(id)?.persistence,
          url: byId.get(id)?.url,
        },
      ]),
    ),
    preferences: readingChoices,
  }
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
