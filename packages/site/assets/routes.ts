import { editorSource } from "virtual:docs-client-features"
import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { canonicalContextUrl, managerChange, scoped, withPageContext } from "./package-manager.ts"
import { fragment } from "./fragment.ts"
import { moveSiteReading, siteReadingPane, siteReadingPosition } from "./site-reading.ts"

import { readReadingPosition, saveReadingPosition } from "./reading-position.ts"

const loadTransition = () => import("./route-transition.ts")

/** How a page change treats history: a new entry, a browser traversal, or the displayed page updated in place. */
type ChangeMode = "push" | "traversal" | "refresh" | "context"

/** A `docs dev` build changed the displayed page: the handler reports the update's outcome through `done`. */
type DevUpdate = CustomEvent<{ revision: string; done(result: Promise<string | undefined>): void }>

export function mountRoutes(options: {
  beforeChange: (refresh: boolean) => void
  /** May return a promise of the page's enhancement, which a refresh awaits before restoring focus and scroll. */
  afterChange: (searchChanged: boolean, refresh: boolean) => void | Promise<void>
}) {
  const current = canonicalContextUrl(new URL(location.href), document)
  if (current.href !== location.href) history.replaceState(history.state, "", current.href)
  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return
      const anchor = event.target.closest<HTMLAnchorElement>("a[href]")
      if (
        !anchor ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("href")?.startsWith("#")
      )
        return
      // Language links select a different edition of the same article. Carry
      // the active preferences without reapplying the outgoing language.
      const language =
        anchor.hreflang && anchor.closest("[data-docs-language-menu]") && scoped
          ? { [scoped.localeKey]: anchor.hreflang }
          : undefined
      if (
        !language &&
        anchor.closest(
          '[data-slot="editions"], [data-docs-switcher], [data-docs-language-menu], [data-docs-resume-product], [data-docs-mobile-resume-product]',
        )
      )
        return
      const original = anchor.getAttribute("href")!
      const href = withPageContext(anchor.href, language)
      if (href === anchor.href) return
      anchor.href = href
      setTimeout(() => {
        if (anchor.href === href) anchor.setAttribute("href", original)
      }, 0)
    },
    true,
  )
  const layout = document.querySelector<HTMLElement>("[data-docs-layout]")
  if (!layout || !document.documentElement.hasAttribute("data-docs-soft-navigation"))
    return {
      navigate: (href: string, context?: Record<string, string>) =>
        location.assign(withPageContext(href, context)),
      syncContext: async () => false,
    }

  const scrollPositions = new Map<string, [number, number]>()
  const stateKey = "docsSdkEntry"
  const newEntry = () => `${Date.now()}-${Math.random()}`
  let displayed = new URL(location.href)
  let request: AbortController | undefined
  let entry = markEntry()
  history.scrollRestoration = "manual"

  function markEntry(): string {
    const state = history.state as Record<string, unknown> | null
    const id = state?.[stateKey]
    if (typeof id === "string") return id
    const assigned = newEntry()
    history.replaceState({ ...state, [stateKey]: assigned }, "", location.href)
    return assigned
  }

  function remember() {
    if (location.href === displayed.href) scrollPositions.set(entry, siteReadingPosition())
  }

  function persist() {
    const pane = siteReadingPane()
    if (pane) saveReadingPosition(pane, entry, displayed.href)
  }

  function restore(url: URL, traversal = false, loadingPage = false) {
    const target = document.getElementById(fragment(url.hash))
    const pane = siteReadingPane()
    const saved = traversal && pane && readReadingPosition(entry, url.href)
    if (saved && pane) {
      if (window.__docsRestoreReading) window.__docsRestoreReading(pane, saved, target, loadingPage)
      else {
        moveSiteReading(saved.position)
        const currentEntry = entry
        void import("./reading-restore.ts")
          .then(({ restoreReadingPosition }) => {
            if (entry === currentEntry && pane.isConnected && pane.scrollTop === saved.position[1])
              restoreReadingPosition(pane, saved, target, undefined, loadingPage)
          })
          .catch(() => {})
      }
    } else {
      const position = traversal && scrollPositions.get(entry)
      if (position) moveSiteReading(position)
      else if (target) target.scrollIntoView({ behavior: "instant" })
      else moveSiteReading([0, 0])
    }
  }

  /**
   * Show `url`. A refresh resolves to the build revision it displayed, or rejects when the page cannot be replaced in
   * place, so its caller can reload; the other modes fall back to loading the page themselves.
   */
  async function change(
    url: URL,
    mode: ChangeMode,
    commitChoice?: () => void,
    animate = false,
  ): Promise<string | undefined> {
    const refresh = mode === "refresh"
    const contextChange = mode === "context"
    const preserve = refresh || contextChange
    const blocked = () => {
      if (!editorSource) return false
      const event = refresh ? "docs:before-dev-update-commit" : "docs:before-page-change"
      if (dispatchEvent(new Event(event, { cancelable: true }))) return false
      // A history traversal has already changed the URL. Keep the displayed
      // document addressable, with the requested destination one Back away.
      if (mode === "traversal" && location.href !== displayed.href)
        history.pushState({ [stateKey]: entry }, "", displayed.href)
      return true
    }
    if (!refresh && blocked()) return
    if (mode === "push") {
      remember()
      persist()
    }
    request?.abort()
    const controller = new AbortController()
    request = controller
    const fallback = () => {
      if (!refresh && blocked()) return
      if (preserve) throw new Error("Cannot update this page in place.")
      if (mode === "traversal" || location.href === url.href) location.reload()
      else location.assign(url.href)
    }
    try {
      const file = scoped?.contextPage(url)
      const address = file
        ? new URL((document.documentElement.dataset.docsRoot ?? "/") + file, url.origin).href
        : url.href
      const transition = loadTransition()
      void transition.catch(() => {})
      const response = await fetch(address, {
        signal: controller.signal,
        headers: { Accept: "text/html" },
        ...(refresh && { cache: "no-store" as const }),
      })
      if (controller.signal.aborted) return
      if (
        !response.ok ||
        response.redirected ||
        !response.headers.get("content-type")?.startsWith("text/html")
      ) {
        fallback()
        return
      }
      const html = await response.text()
      if (controller.signal.aborted) return
      const { prepareRoute } = await transition
      if (controller.signal.aborted) return
      const route = await prepareRoute(
        html,
        layout!,
        url,
        controller.signal,
        mode,
        displayed.pathname,
        animate,
      )
      if (controller.signal.aborted) return
      if (!route) {
        fallback()
        return
      }
      // A draft can open while the next page is in flight.
      if (blocked()) return
      const { next, state } = route
      canonicalContextUrl(url, next)
      const preferenceChanged = displayed.search !== url.search
      // Release editor portals only after both draft checks pass. Navigation
      // reconciliation can otherwise reuse their hosts as ordinary shell nodes.
      if (editorSource && !refresh) dispatchEvent(new Event("docs:before-page-commit"))
      options.beforeChange(preserve)
      if (mode === "push") history.pushState({ [stateKey]: newEntry() }, "", url.href)
      else if ((refresh || commitChoice) && url.href !== location.href)
        history.replaceState(history.state, "", url.href)
      entry = markEntry()
      displayed = url
      const { main, searchAttributesChanged } = route.commit()
      const searchChanged = preferenceChanged || refresh || searchAttributesChanged
      main.tabIndex = -1
      commitChoice?.()
      // Rebind an active editor only after a successful page replacement.
      if (editorSource && !refresh) dispatchEvent(new Event("docs:page-change"))
      if (state) {
        const { revision, restore: restoreReading } = route.preserveReading()
        await options.afterChange(searchChanged || contextChange, refresh)
        if (controller.signal.aborted) return revision
        // Enhancers replace server markup, so focus and scroll return once they finish.
        restoreReading()
        return revision
      }
      main.focus({ preventScroll: true })
      restore(url, mode === "traversal", true)
      route.play()
      void options.afterChange(searchChanged, false)
    } catch (error) {
      if (controller.signal.aborted) return
      if (refresh) {
        if (blocked()) return
        throw error
      }
      reportNavigationError(error)
      fallback()
    } finally {
      if (request === controller) request = undefined
    }
  }

  let running: Promise<unknown> | undefined
  function run(url: URL, mode: ChangeMode, commitChoice?: () => void, animate = false) {
    const task = change(url, mode, commitChoice, animate)
    const settled = (): void => {
      if (running === pending) running = undefined
    }
    const pending = task.then(settled, settled)
    running = pending
    return task
  }

  // `docs dev` rebuilt the displayed page: show it in place once any navigation in progress settles.
  addEventListener("docs:dev-update", (event) => {
    const { detail } = event as DevUpdate
    if (typeof detail?.done !== "function") return
    event.preventDefault()
    detail.done(
      (async () => {
        while (running) await running
        return run(new URL(displayed.href), "refresh")
      })(),
    )
  })

  function navigate(href: string, context?: Record<string, string>) {
    const url = new URL(withPageContext(href, context), location.href)
    if (isInternalPage(url)) void run(url, "push")
    else location.assign(url.href)
  }

  function isInternalPage(url: URL) {
    return (
      url.origin === location.origin &&
      /^https?:$/.test(url.protocol) &&
      url.pathname.endsWith("/") &&
      (url.pathname !== location.pathname || url.search !== location.search)
    )
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || !isPrimaryNavigation(event) || !(event.target instanceof Element))
      return
    const anchor = event.target.closest<HTMLAnchorElement>("a[href]")
    if (
      !(anchor instanceof HTMLAnchorElement) ||
      (anchor.target && anchor.target !== "_self") ||
      anchor.hasAttribute("download")
    )
      return
    const url = new URL(anchor.href)
    if (
      siteReadingPane() &&
      url.origin === displayed.origin &&
      url.pathname === displayed.pathname &&
      url.search === displayed.search &&
      url.hash &&
      !url.hash.includes(":~:") &&
      document.getElementById(fragment(url.hash))
    ) {
      event.preventDefault()
      request?.abort()
      remember()
      persist()
      const previous = displayed.href
      history.pushState({ ...history.state, [stateKey]: newEntry() }, "", url.href)
      entry = markEntry()
      displayed = url
      restore(url)
      if (previous !== url.href)
        window.dispatchEvent(
          new HashChangeEvent("hashchange", { oldURL: previous, newURL: url.href }),
        )
      return
    }
    if (!isInternalPage(url)) return
    event.preventDefault()
    void run(url, "push")
  })
  addEventListener("scroll", remember, { passive: true })
  layout.addEventListener(
    "scroll",
    (event) => {
      if (event.target === layout.querySelector(":scope > main")) remember()
    },
    { capture: true, passive: true },
  )
  addEventListener("pagehide", () => {
    if (location.href === displayed.href) persist()
  })
  addEventListener("popstate", () => {
    persist()
    const url = new URL(location.href)
    if (url.pathname !== displayed.pathname || url.search !== displayed.search)
      void run(url, "traversal")
    else {
      request?.abort()
      displayed = url
      entry = markEntry()
      restore(url, true)
    }
  })
  addEventListener("hashchange", () => {
    const url = new URL(location.href)
    if (
      url.pathname !== displayed.pathname ||
      url.search !== displayed.search ||
      url.hash === displayed.hash
    )
      return
    displayed = url
    entry = markEntry()
  })
  let pendingContext: string | undefined
  async function syncContext() {
    const url = new URL(location.href)
    const file = scoped?.contextPage(url)
    const rendered = document.querySelector<HTMLElement>("main")?.dataset.docsContextPage
    if (file === rendered && pendingContext === undefined) return false
    const selection = file ?? ""
    if (pendingContext === selection) return false
    pendingContext = selection
    try {
      await run(url, "context")
      return document.querySelector<HTMLElement>("main")?.dataset.docsContextPage === file
    } finally {
      if (pendingContext === selection) pendingContext = undefined
    }
  }
  function reportNavigationError(error: unknown) {
    console.error("Documentation navigation failed.", error)
  }
  scoped?.setChoiceTransition((url, commit, animate) => {
    const main = layout.querySelector("main")
    if (!main || scoped?.contextPage(url) === main.dataset.docsContextPage) return false
    void run(url, "context", commit, animate).catch(reportNavigationError)
    return true
  })
  window.addEventListener(managerChange, () => {
    displayed = new URL(location.href)
    void syncContext().catch(reportNavigationError)
  })
  return { navigate, syncContext }
}
