---
dimensions: { locale: en }
description: "Remember reading choices, isolate them by semantic scope, and connect custom preference storage."
---

# Persist Context and Dimension choices

A Context key or a Dimension remembers a choice when it declares `persistence`. Add `persistence: "local"` for a long-lived preference on a browser. Keep transient preview state in memory by omitting the setting.

```ts title="content/contexts/runtime.context.ts"
import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const runtime = defineContextKey({
  id: "runtime",
  values: ["node", "bun"],
  default: "node",
  writable: true,
  persistence: { adapter: "local", sync: true },
})

export default defineContext({
  keys: [runtime],
  dimensions: [runtime],
  grants: { Tabs: { read: [runtime.id], write: [runtime.id] } },
})
```

Add a key to `dimensions` when that same choice selects published resource variants. Controls using the binding share one preference. Leave independent keys out of the list. Use [editions](/site/editions/) for complete documents with their own routes and fallback policies.

| Adapter   | Lifetime                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------- |
| `memory`  | The current persistence runtime.                                                               |
| `local`   | Browser storage shared by tabs on the origin. Set `sync: true` to follow changes in open tabs. |
| `session` | Browser session storage scoped to the tab's browsing session.                                  |
| `cookie`  | Browser cookie storage, readable by request-time hosts that configure cookie recovery.         |
| Custom ID | The adapter registered for the host or active account.                                         |

Try the shared preference on the [Package Install page](/framework/components/code/package-install/). Select a manager and open the bare page URL again. The browser restores your choice. An incoming URL with `?pm=bun` selects Bun for that visit. Only an explicit selection saves the choice. On this site, use the Docs brand link to resume a remembered product and language. A direct link still opens the edition at that address. Only selections from the product or language menu change those preferences.

## Choose a stable scope

| Key scope  | Storage owner                                                                            |
| ---------- | ---------------------------------------------------------------------------------------- |
| `project`  | The project identified by `site.persistenceId` or its package name. This is the default. |
| `scope`    | The declared semantic scope.                                                             |
| `document` | A logical document's scope and ID, shared by that document's editions.                   |
| `section`  | An explicit section identity inside a logical document.                                  |
| `example`  | An explicit example identity inside a document or section.                               |

A custom host supplies the matching identity to `createContextStore` or a child scope. Use a distinct `site.persistenceId` when separate deployments share a package name on one origin. Pass `namespace` for independent products that share a project ID and `account` for an authenticated preference partition. Use stable opaque account identifiers from the authenticated host. Dispose the runtime and open a new one when the account changes. Temporary child overrides and locked values stay within their scope. If a required identity is missing, the store still works in memory.

## Resolve a choice and reset it

The effective user request comes from the explicit URL, the current selection, the remembered preference, then the declared default. A host lock takes precedence over all of those inputs. Resolution may return a different edition when the requested one is unavailable. The remembered record retains the user's selection, so a fallback cannot overwrite it. A shared link takes precedence for the current visit without changing the record. Reset clears the record and lets the remaining request or default determine the result.

`ContextScope.resolution()` reports the requested, resolved and persisted values. For an edition, inspect the Dimension decision to see the requested and resolved values, fallback reason, and destination. Keep URL and persistence settings independent. Revalidate permissions using the host's Access rules before serving documents, assets or account data.

## Register an adapter

An adapter reads and writes serialized records. It may return promises, while `get`, `set`, derived computations, and subscriptions remain synchronous. The runtime validates restored values against the key, ignores late recovery after a new selection, and orders writes and resets. For asynchronous operations, honor the supplied abort signal when your storage supports cancellation. Handle failures through the runtime's `onError` callback.

```ts title="preferences.ts"
import { definePersistenceAdapter } from "@docs-sdk-dev/core/context"

type AccountPreferences = {
  get(key: string, options: { signal: AbortSignal }): Promise<string | undefined>
  set(key: string, record: string, options: { signal: AbortSignal }): Promise<void>
  delete(key: string, options: { signal: AbortSignal }): Promise<void>
}

export function accountAdapter(preferences: AccountPreferences) {
  return definePersistenceAdapter({
    id: "account",
    read: (key, { signal }) => preferences.get(key, { signal }),
    write: (key, record, { signal }) => preferences.set(key, record, { signal }),
    remove: (key, { signal }) => preferences.delete(key, { signal }),
  })
}
```

Pass `adapters` to `createPersistenceRuntime` or `createBrowserPersistence`. An Extension can contribute `persistenceAdapters` and `persistenceMigrations` for a custom host to pass from `createRegistry().persistence`. For Site, contribute `persistenceModules` from a discovered `.extension.ts`. Each project-relative `./` path or installed package entry exports a default object with `adapters` and optional `migrations`. In React or Next.js, supply browser-compatible adapters through `PersistenceProvider` from the host’s client entry. For Next request rendering, supply server adapters through `createDocs({ persistenceForRequest })`. Keep credentials and account storage behind a trusted host. The [IndexedDB example](https://github.com/LioRael/docs-sdk/blob/main/tests/fixtures/playground-persistence/site/reading-persistence.ts) shows a browser adapter without a service dependency.

## Evolve stored values

Increase `version` when changing the meaning or accepted representation of a preference. Set `migrate` to a registered function name in a published contract. A standalone Context store can take a callback. Return a replacement value or `undefined` to discard the old preference. The runtime validates replacements before saving them. Set `expiration` in milliseconds to use a finite lifetime. A missing, expired, invalid or inaccessible record falls back to an eligible value.

For existing Site Dimension records, pass the previous mount as `legacyBasePath` when assembling a custom browser runtime. Early Context records used origin-wide keys with no project identity. Set `site.migrateLegacyContext: true` for Site, or `migrateLegacyContext: true` in a custom browser runtime, only when you can attribute those records to this project. The runtime reuses the valid old value and removes its old record after a successful write. Existing headless `ContextStorage` adapters still work.

## Render and hydrate

Static rendering and public ISR use the published defaults and URL or edition context. Attach the browser runtime after the initial render to recover local preferences. For personalized SSR, create a fresh request snapshot using request cookies or account adapters, render with that snapshot, and hydrate with the same values. Return private, non-cacheable HTML when the rendered response includes preferences from that request. Leave canonical URLs tied to the document identity. For shared CDN or ISR output, recover personalized choices in the browser.

For a Next.js route, use `getPage` for shared SSG or ISR and `getPageForRequest` from a request-time route. The latter pulls a request-specific snapshot and opts out of Next's prerendering. Standalone React hosts can use `createPageContextPresenter` to attach the snapshot to the page passed to `DocsPage`. A custom host can call `createRequestContextSnapshot` and use `createBrowserContextBridge` with a deferred activation. The built-in Site server handles this step for cookie-backed keys when serving a request-rendered build.

See the [Context API](/reference/api/core-context/), [Context bridge API](/reference/api/web-context-bridge/), and [Web adapters API](/reference/api/web-persistence/).
