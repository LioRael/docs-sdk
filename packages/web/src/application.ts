import type { Context } from "@docs-sdk-dev/reader"
import type { DocsRequestPreferences } from "./context-bridge.js"
import { awaitOperation } from "./runtime-loading.js"
import {
  createDocsRuntime,
  type PageRequest,
  type PageResolution,
  type ReaderRuntimeOptions,
  type RuntimeReader,
} from "./runtime.js"

type Awaitable<T> = T | Promise<T>
export type AuthorizedPublication<P, State = undefined> = {
  context?: Context
  /** Request-local host presentation, such as account information or an access status. */
  state?: State
  dispose?(): void
} & (
  | { publication: P }
  | {
      revision: string
      /** Defer projection until an authorized route actually needs the publication. */
      load(): P
    }
)

export interface DocsHost<P extends RuntimeReader, State = undefined> {
  /** The host owns authorization. Only an already-filtered view may be returned. */
  access?(request: Request, publicView: P): Awaitable<AuthorizedPublication<P, State> | null>
  /** The host supplies the verified account if preferences depend on the signed-in user. */
  persistence?(request: Request): Awaitable<DocsRequestPreferences | undefined>
  router?: ReaderRuntimeOptions["router"]
  events?: ReaderRuntimeOptions["events"]
}

export interface DocsApplicationOptions<P extends RuntimeReader, R = undefined, State = undefined> {
  /** Opening again selects the latest public revision. An open scope stays pinned. */
  publication: P | ((signal?: AbortSignal) => Awaitable<P>)
  host?: DocsHost<P, State>
  runtime?: Omit<
    ReaderRuntimeOptions<R>,
    "reader" | "visibility" | "signal" | "router" | "events" | "search"
  >
}

/** One application owns its publication source and optional host integrations. */
export function createDocs<P extends RuntimeReader, R = undefined, State = undefined>({
  publication: source,
  host,
  runtime: options,
}: DocsApplicationOptions<P, R, State>) {
  function openPublic(signal?: AbortSignal) {
    const load = () => (typeof source === "function" ? source(signal) : source)
    return signal ? awaitOperation(signal, load) : Promise.resolve().then(load)
  }
  function scope(
    publicView: P,
    {
      request,
      authorized,
      signal: parent = request?.signal,
    }: {
      request?: Request
      authorized?: AuthorizedPublication<P, State> | null
      signal?: AbortSignal
    } = {},
  ) {
    const visibility = authorized === undefined ? "public" : "protected"
    const revision = publicView.manifest.buildRevision
    let publication = authorized && "publication" in authorized ? authorized.publication : undefined
    const lifetime = new AbortController()
    const signal = parent ? AbortSignal.any([lifetime.signal, parent]) : lifetime.signal
    let runtime: ReturnType<typeof createDocsRuntime<ReaderRuntimeOptions<R>>> | undefined
    let preferences: Promise<DocsRequestPreferences | undefined> | undefined
    function view() {
      signal.throwIfAborted()
      if (authorized === null) return
      if (authorized === undefined) return publicView
      if (!publication && "load" in authorized) {
        const loaded = authorized.load()
        if (loaded.manifest.buildRevision !== revision) {
          lifetime.abort()
          throw new Error("The request publication does not match the public build revision.")
        }
        publication = loaded
      }
      return publication
    }
    const getRuntime = () => {
      const selected = view()
      if (!selected) return
      return (runtime ??= createDocsRuntime({
        ...options,
        reader: selected,
        context: { ...options?.context, ...authorized?.context },
        visibility,
        signal,
        router: host?.router,
        events: host?.events,
      }))
    }
    signal.addEventListener(
      "abort",
      () => {
        runtime?.dispose()
        authorized?.dispose?.()
        runtime = undefined
        publication = undefined
        preferences = undefined
      },
      { once: true },
    )
    return {
      publicView,
      get publication() {
        return view()
      },
      state: authorized?.state,
      revision,
      access: authorized === null ? ("denied" as const) : visibility,
      signal,
      get runtime() {
        return getRuntime()
      },
      resolvePage(target: PageRequest): PageResolution {
        return getRuntime()?.resolvePage(target) ?? { status: "denied" }
      },
      /** The namespace may be personalized, so it is memoized only within this scope. */
      preferences() {
        signal.throwIfAborted()
        if (!request || authorized === null || !host?.persistence) return Promise.resolve(undefined)
        return (preferences ??= awaitOperation(signal, () => host.persistence!(request)).catch(
          (error) => {
            preferences = undefined
            throw error
          },
        ))
      },
      dispose: () => lifetime.abort(),
    }
  }

  return {
    /** Open a fresh public scope, for example after a new build is published. */
    async open({ signal }: { signal?: AbortSignal } = {}) {
      const publicView = await openPublic(signal)
      signal?.throwIfAborted()
      return scope(publicView, { signal })
    },
    async forRequest(request: Request) {
      const publicView = await openPublic(request.signal)
      request.signal.throwIfAborted()
      const authorization = Promise.resolve(host?.access?.(request, publicView))
      const authorized = await awaitOperation(request.signal, () => authorization).catch(
        (error) => {
          if (request.signal.aborted)
            void authorization.then((view) => view?.dispose?.()).catch(() => {})
          throw error
        },
      )
      if (request.signal.aborted) {
        authorized?.dispose?.()
        request.signal.throwIfAborted()
      }
      if (authorized) {
        const revision =
          "publication" in authorized
            ? authorized.publication.manifest.buildRevision
            : authorized.revision
        if (revision !== publicView.manifest.buildRevision) {
          authorized.dispose?.()
          throw new Error("The request publication does not match the public build revision.")
        }
      }
      return scope(publicView, { request, authorized })
    },
  }
}
