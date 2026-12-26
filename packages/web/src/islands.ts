export type { DocumentSessionSnapshot } from "./document-state.js"
import type { IslandActivation, IslandPreload } from "@docs-sdk-dev/core"
import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"

export * from "./island-adapter.js"
export * from "./island-preload.js"
import {
  createIslandPreloader,
  type IslandResource,
  type IslandPreloadBudget,
  type IslandPreloadEvent,
} from "./island-preload.js"
import {
  readIslandPreview,
  type IslandLoader,
  type IslandMount,
  type IslandMountFunction,
  type IslandInstance,
} from "./island-adapter.js"

const claimed = new WeakSet<HTMLElement>()

export type IslandState =
  "preparing" | "prepared" | "activating" | "mounted" | "hydrated" | "failed" | "disposed"

/** Activate only explicitly registered modules in one host surface. Aborting the lifetime disposes mounted islands. */
export interface IslandOptions {
  signal: AbortSignal
  exampleEvents?: DocumentationClientEvents
  contextValues?: import("./context-bridge.js").IslandContext["contentValues"]
  context?(
    name: string,
    wrapper: HTMLElement,
    lifetime: AbortSignal,
  ): import("@docs-sdk-dev/core/context").ContextController | undefined
  /** The host opts into hydration only for a matching framework and publication revision. */
  hydration?(
    wrapper: HTMLElement,
    name: string,
  ): { host: HTMLElement; adapter: string; revision?: string } | undefined
  shadow?(name: string): boolean
  /** Legacy explicit opt-in to module evaluation on hover. Prefer resource-only preload policies. */
  prefetchOnHover?(name: string): boolean
  resources?(name: string, wrapper: HTMLElement): IslandResource | undefined
  preloader?: ReturnType<typeof createIslandPreloader>
  defaultPreload?: IslandPreload
  preloadBudget?: Partial<IslandPreloadBudget>
  onPreload?(event: IslandPreloadEvent): void
  onState?(name: string, state: IslandState): void
  portalRoot?(wrapper: HTMLElement): Element | ShadowRoot
  activateLabel?(name: string): string
  agentConfirmation?(name: string): string
  onError?(error: unknown, name: string): void
}

export type IslandTrigger = (
  control: HTMLElement,
  label: string,
  activate: (trigger: HTMLElement) => void,
) => () => void

function portableAnchorIds(wrapper: HTMLElement) {
  const ids = new Set<string>()
  for (const element of wrapper.querySelectorAll("[id]")) {
    // Copy controls can mount before an island. Their SVG paint resources are not document fragments.
    if (element.closest("svg defs")) continue
    const slot = element.closest("[data-docs-children]")
    if (element.id && (!slot || !wrapper.contains(slot))) ids.add(element.id)
  }
  return ids
}

function protectPortableAnchors(container: HTMLElement, ids: ReadonlySet<string>) {
  function removeDuplicates() {
    for (const element of [container, ...container.querySelectorAll("[id]")])
      if (ids.has(element.id)) element.removeAttribute("id")
  }
  removeDuplicates()
  const observer = new MutationObserver(removeDuplicates)
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["id"],
  })
  return () => observer.disconnect()
}

export function mountDocumentValues(
  root: ParentNode,
  signal: AbortSignal,
  contextValues?: IslandOptions["contextValues"],
) {
  if (root.querySelector("[data-docs-scope]"))
    return import("./document-state.js").then(({ documentState }) =>
      documentState(root, signal, contextValues),
    )
}

export function mountContentIslands(
  root: ParentNode,
  registry: Readonly<Record<string, IslandLoader>>,
  options: IslandOptions,
  renderTrigger: IslandTrigger,
) {
  const { signal } = options
  const documentState = mountDocumentValues(root, signal, options.contextValues)
  const islands = new Map<
    HTMLElement,
    {
      activate(): Promise<void> | undefined
      prepare(): Promise<void> | undefined
    }
  >()
  const instances = new Map<HTMLElement, IslandInstance>()
  const controls = {
    async snapshot() {
      return (await documentState)?.snapshot()
    },
    async restore(snapshot: import("./document-state.js").DocumentSessionSnapshot) {
      const session = await documentState
      if (!session) throw new Error("No mounted document session.")
      session.restore(snapshot)
    },
    activate: (wrapper: HTMLElement) => islands.get(wrapper)?.activate(),
    /** Explicitly evaluate a trusted island module without creating an instance. */
    prepare: (wrapper: HTMLElement) => islands.get(wrapper)?.prepare(),
    update(wrapper: HTMLElement, props: IslandMount["props"]) {
      const instance = instances.get(wrapper)
      if (!instance?.update) return false
      instance.update(props)
      return true
    },
  }
  if (signal.aborted) return controls
  const visible = new Map<Element, () => void>()
  const observer =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries)
              if (entry.isIntersecting) {
                observer!.unobserve(entry.target)
                visible.get(entry.target)?.()
                visible.delete(entry.target)
              }
          },
          { rootMargin: "200px" },
        )
      : undefined
  signal.addEventListener(
    "abort",
    () => {
      observer?.disconnect()
      visible.clear()
      islands.clear()
      instances.clear()
    },
    { once: true },
  )
  const prepared = new WeakMap<() => Promise<IslandMountFunction>, Promise<IslandMountFunction>>()
  let preloader = options.preloader
  for (const wrapper of root.querySelectorAll<HTMLElement>("[data-docs-island]")) {
    const name = wrapper.dataset.docsComponent ?? ""
    if (!Object.hasOwn(registry, name) || wrapper.hasAttribute("data-docs-mounted")) continue
    const policy = (wrapper.dataset.docsActivation ?? "visible") as IslandActivation
    if (policy === "static" || policy === "never" || claimed.has(wrapper)) continue
    claimed.add(wrapper)
    signal.addEventListener("abort", () => claimed.delete(wrapper), { once: true })
    const fallback = Array.from(wrapper.childNodes)
    let pending: Promise<void> | undefined
    let interactionControl: HTMLElement | undefined
    const entry = registry[name]!
    function hydrationTarget() {
      if (!entry.hydration || (!options.hydration && options.shadow?.(name))) return
      const ssr = options.hydration ? options.hydration(wrapper, name) : readIslandPreview(wrapper)
      if (
        ssr?.revision &&
        ssr.revision === entry.hydration.revision &&
        ssr.adapter === entry.hydration.id &&
        ssr.host.parentNode === wrapper
      )
        return ssr.host
    }
    const preload =
      (wrapper.dataset.docsPreload as IslandPreload | undefined) ?? options.defaultPreload
    // The resolver, when supplied, controls eligibility for this view.
    const resource = options.resources ? options.resources(name, wrapper) : entry.resources
    if (resource && preload !== "none") {
      preloader ??= createIslandPreloader(wrapper.ownerDocument, {
        signal,
        budget: options.preloadBudget,
        onEvent: options.onPreload,
      })
      preloader.watch(wrapper, resource, preload, policy)
    }
    function reportState(state: IslandState) {
      const report = options.onState
      if (report) queueMicrotask(() => report(name, state))
    }
    function prepareModule(load = entry) {
      const cached = prepared.get(load)
      if (cached) return cached
      reportState("preparing")
      const pending = Promise.resolve()
        .then(() => {
          signal.throwIfAborted()
          return load()
        })
        .then((mount) => {
          if (!signal.aborted) reportState("prepared")
          return mount
        })
        .catch((error) => {
          prepared.delete(load)
          throw error
        })
      prepared.set(load, pending)
      return pending
    }
    if (preload !== "none" && options.prefetchOnHover?.(name))
      wrapper.addEventListener(
        "pointerenter",
        () => {
          void prepareModule().catch(reportError)
        },
        { signal },
      )

    const scope = options.exampleEvents
    const example =
      scope?.visibility === "public"
        ? wrapper.closest<HTMLElement>("[data-docs-example-name]")?.dataset.docsExampleName
        : undefined
    const emitExample =
      example && scope
        ? (name: "example.activated" | "example.run" | "example.failed") => {
            let subject: ReturnType<NonNullable<DocumentationClientEvents["subject"]>>
            try {
              subject = scope.subject?.()
            } catch {
              return
            }
            const delivery = {
              ...scope,
              signal: scope.signal ? AbortSignal.any([signal, scope.signal]) : signal,
            }
            void scope.channel.emit(name, subject ? { example, subject } : { example }, delivery)
          }
        : undefined

    async function start(trigger?: HTMLElement) {
      if (signal.aborted || !root.contains(wrapper)) return
      const hidden = wrapper.closest("[data-docs-when][hidden]")
      if (hidden) {
        const reveal = new MutationObserver(() => {
          if (hidden.hasAttribute("hidden")) return
          reveal.disconnect()
          signal.removeEventListener("abort", stop)
          void activate(trigger)
        })
        const stop = () => reveal.disconnect()
        reveal.observe(hidden, { attributes: true, attributeFilter: ["hidden"] })
        signal.addEventListener("abort", stop, { once: true })
        return
      }
      emitExample?.("example.activated")
      const inline = wrapper.tagName === "SPAN"
      let restoreServer: (() => void) | undefined
      let releaseAnchors: (() => void) | undefined
      let candidate: HTMLElement | undefined
      let abortMount: AbortController | undefined
      try {
        const props = JSON.parse(wrapper.dataset.docsProps ?? "{}") as IslandMount["props"]
        const bindings: IslandMount["bindings"] = wrapper.dataset.docsBindings
          ? (JSON.parse(wrapper.dataset.docsBindings) as IslandMount["bindings"])
          : undefined
        let hydration = hydrationTarget()
        let mount = await prepareModule(hydration ? entry.hydration!.load : entry)
        if (hydration && hydration !== hydrationTarget()) {
          hydration = undefined
          mount = await prepareModule()
        }
        const documentValue = documentState && (await documentState)
        if (signal.aborted || !root.contains(wrapper)) return
        const doc = wrapper.ownerDocument
        const container = hydration ?? doc.createElement(inline ? "span" : "div")
        if (hydration) {
          const serverHost = hydration
          const children = Array.from(serverHost.childNodes, (node) => node.cloneNode(true))
          restoreServer = () => {
            serverHost.replaceChildren(...children.map((node) => node.cloneNode(true)))
            delete serverHost.dataset.docsComponentRoot
            if (options.agentConfirmation) delete serverHost.dataset.agentConfirm
          }
        }
        const shadow =
          !hydration && options.shadow?.(name)
            ? container.attachShadow({ mode: "open" })
            : undefined
        const host = shadow ? doc.createElement(inline ? "span" : "div") : container
        shadow?.append(host)
        if (!hydration && entry.connectedHost) {
          candidate = container
          candidate.hidden = true
          wrapper.append(candidate)
        }
        host.dataset.docsComponentRoot = ""
        if (options.agentConfirmation) host.dataset.agentConfirm = options.agentConfirmation(name)
        const slot = wrapper.querySelector(":scope > [data-docs-children]")
        const children = Array.from(slot?.childNodes ?? [])
        const anchors = hydration ? undefined : portableAnchorIds(wrapper)
        const retainPortable = !!anchors?.size
        if (anchors?.size && !shadow) releaseAnchors = protectPortableAnchors(container, anchors)
        reportState("activating")
        abortMount = new AbortController()
        const lifetime = AbortSignal.any([signal, abortMount.signal])
        const scope = wrapper.closest("[data-docs-theme-scope], [data-docs-page], [data-docs-root]")
        const example = wrapper.closest<HTMLElement>("[data-docs-example]")
        if (example && example.dataset.docsExampleTheme !== "inherit")
          host.dataset.docsStyleIsolate = ""
        const portalRoot = example ? host : scope === doc.documentElement ? doc.body : scope
        const mounted = await mount({
          host,
          props,
          children,
          inline,
          signal: lifetime,
          bindings,
          documentValue:
            documentValue && ((ref, writable) => documentValue(wrapper, ref, writable)),
          portalRoot: options.portalRoot?.(wrapper) ?? shadow ?? portalRoot ?? undefined,
          context: options.context?.(name, wrapper, lifetime),
        })
        const instance = typeof mounted === "function" ? { dispose: mounted } : mounted
        if (signal.aborted || !root.contains(wrapper)) {
          abortMount.abort()
          releaseAnchors?.()
          instance.dispose()
          candidate?.remove()
          restoreServer?.()
          return
        }
        instances.set(wrapper, instance)
        const returnFocus = trigger !== undefined && doc.activeElement === trigger
        signal.addEventListener(
          "abort",
          () => {
            releaseAnchors?.()
            instance.dispose()
            slot?.replaceChildren(...children)
            if (restoreServer) restoreServer()
            else wrapper.replaceChildren(...fallback)
            if (interactionControl) interactionControl.hidden = false
            delete wrapper.dataset.docsMounted
            reportState("disposed")
          },
          { once: true },
        )
        if (!hydration) {
          if (candidate) candidate.hidden = false
          if (retainPortable) {
            // Canonical fragments still point into the portable content after the island mounts.
            slot?.remove()
            wrapper.append(container)
          } else wrapper.replaceChildren(container)
        }
        if ((hydration || retainPortable) && interactionControl) interactionControl.hidden = true
        wrapper.dataset.docsMounted = ""
        reportState(hydration ? "hydrated" : "mounted")
        emitExample?.("example.run")
        if (returnFocus) {
          const target = host.querySelector<HTMLElement>(
            'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex="0"]',
          )
          if (target) target.focus()
          else {
            host.tabIndex = -1
            host.focus()
          }
        }
      } catch (error) {
        abortMount?.abort()
        releaseAnchors?.()
        candidate?.remove()
        restoreServer?.()
        emitExample?.("example.failed")
        reportError(error)
      }
    }
    function reportError(error: unknown) {
      if (signal.aborted) return
      reportState("failed")
      options.onError?.(error, name)
    }
    function activate(trigger?: HTMLElement) {
      if (!wrapper.hasAttribute("data-docs-mounted"))
        pending ??= start(trigger).finally(() => {
          pending = undefined
        })
      return pending
    }
    islands.set(wrapper, {
      activate,
      prepare() {
        if (!signal.aborted && root.contains(wrapper))
          return prepareModule(hydrationTarget() ? entry.hydration!.load : entry).then(
            () => undefined,
            (error) => {
              if (!signal.aborted) reportState("failed")
              throw error
            },
          )
      },
    })
    if (policy === "manual") {
      wrapper.addEventListener(
        "docs-activate-island",
        (event) =>
          (
            event as CustomEvent<
              { respondWith?(promise: Promise<void> | undefined): void } | undefined
            >
          ).detail?.respondWith?.(activate()),
        { signal },
      )
      continue
    }
    if (policy === "interaction") {
      const control = wrapper.ownerDocument.createElement("span")
      interactionControl = control
      wrapper.append(control)
      const dispose = renderTrigger(
        control,
        options.activateLabel?.(name) ?? `Open ${name}`,
        (trigger) => {
          void activate(trigger)
        },
      )
      signal.addEventListener(
        "abort",
        () => {
          dispose()
          control.remove()
        },
        { once: true },
      )
    } else if (policy === "idle") {
      const win = wrapper.ownerDocument.defaultView!
      if (typeof win.requestIdleCallback === "function") {
        const id = win.requestIdleCallback(() => void activate(), { timeout: 1500 })
        signal.addEventListener("abort", () => win.cancelIdleCallback(id), { once: true })
      } else {
        const id = win.setTimeout(() => void activate(), 0)
        signal.addEventListener("abort", () => win.clearTimeout(id), { once: true })
      }
    } else if (policy === "visible" && observer) {
      visible.set(wrapper, () => void activate())
      observer.observe(wrapper)
    } else void activate()
  }
  return controls
}
