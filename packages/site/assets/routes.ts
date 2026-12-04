import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { canonicalContextUrl, managerChange, scoped, withPageContext } from "./package-manager.ts"
import { fragment } from "./fragment.ts"
import { patchChildren } from "./navigation-tree.ts"

const pageRegion = ":scope > [data-docs-page-region]"
const externalControls = (page: Document) =>
  Array.from(page.querySelectorAll("[data-docs-switcher]")).some(
    (node) => !node.closest("main, [data-docs-nav]"),
  )
const metadata =
  'title, meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], meta[name="robots"], script[data-docs-metadata], link[rel="canonical"], link[hreflang], link[rel="alternate"][type="text/markdown"], link[data-docs-native-client], script[data-docs-island-resources], meta[data-docs-mermaid]'
const stylesheets = "link[data-docs-style], link[data-docs-native-style]"
const shellStylesheets = "link[data-docs-style]:not([data-docs-page-style])"
const nativeHeadStylesheets = "link[data-docs-native-head-style]"
const buildMeta = 'meta[name="docs-build"]'
const accordionHosts = "[data-docs-accordions]"
const clientScript = (page: Document) =>
  page.querySelector("script[data-docs-client]")?.getAttribute("src")
const styleHrefs = (page: Document, selector = stylesheets) =>
  JSON.stringify(
    Array.from(page.head.querySelectorAll(selector), (link) => link.getAttribute("href")),
  )
const identity = (page: Document) =>
  JSON.stringify([
    page.querySelector<HTMLMetaElement>(buildMeta)?.content,
    clientScript(page),
    styleHrefs(page, shellStylesheets),
  ])

/** How a page change treats history: a new entry, a browser traversal, or the displayed page updated in place. */
type ChangeMode = "push" | "traversal" | "refresh" | "context"

/** What a refresh keeps from the page it replaces. */
type PageState = {
  scroll: [number, number]
  focus?: {
    id: string
    tag: string
    text: string | null
    index: number
    preference?: { name: string; placement: string }
  }
  accordions: string[][]
  details?: boolean[]
}

/** A `docs dev` build changed the displayed page: the handler reports the update's outcome through `done`. */
type DevUpdate = CustomEvent<{ revision: string; done(result: Promise<string | undefined>): void }>

const plainDetails = (scope: ParentNode) =>
  Array.from(scope.querySelectorAll("details")).filter(
    (details) => !details.closest(accordionHosts),
  )

function captureState(layout: HTMLElement): PageState {
  const main = layout.querySelector("main")
  const active = document.activeElement
  let focus: PageState["focus"]
  const preference = active?.closest<HTMLElement>('[data-docs-kind="preference"]')
  if (active && active !== document.body && (main?.contains(active) || preference)) {
    const tag = active.localName
    const text = active.textContent
    focus = {
      id: active.id,
      tag,
      text,
      preference:
        preference?.dataset.docsSwitcher && preference.dataset.docsPreferencePlacement
          ? {
              name: preference.dataset.docsSwitcher,
              placement: preference.dataset.docsPreferencePlacement,
            }
          : undefined,
      index: Array.from(main?.querySelectorAll(tag) ?? [])
        .filter((node) => node.textContent === text)
        .indexOf(active),
    }
  }
  const accordions = Array.from(layout.querySelectorAll<HTMLElement>(accordionHosts), (host) => {
    const details = host.querySelectorAll<HTMLDetailsElement>(":scope > details")
    // An accordion that is not enhanced yet still holds its server markup.
    if (details.length)
      return Array.from(details).flatMap((detail, index) => (detail.open ? [String(index)] : []))
    return Array.from(host.querySelectorAll<HTMLElement>("[data-docs-accordion-value]"))
      .filter(
        (item) =>
          item.parentElement?.closest(accordionHosts) === host &&
          item.querySelector("[aria-expanded]")?.getAttribute("aria-expanded") === "true",
      )
      .map((item) => item.dataset.docsAccordionValue!)
  })
  return {
    scroll: [scrollX, scrollY],
    focus,
    accordions,
    details: main ? plainDetails(main).map((details) => details.open) : undefined,
  }
}

/** Open the incoming page's disclosures as the reader left them, before its enhancers read them. */
function applyDisclosures(incoming: HTMLElement, state: PageState) {
  Array.from(incoming.querySelectorAll<HTMLElement>(accordionHosts)).forEach((host, index) => {
    const open = state.accordions[index]
    if (!open) return
    host.querySelectorAll<HTMLDetailsElement>(":scope > details").forEach((details, value) => {
      details.open = open.includes(String(value))
    })
  })
  const main = incoming.querySelector(":scope > main")
  const details = main ? plainDetails(main) : []
  if (state.details?.length === details.length)
    details.forEach((node, index) => {
      node.open = state.details![index]!
    })
}

function restoreFocus(layout: HTMLElement, focus: PageState["focus"]) {
  if (!focus) return
  const main = layout.querySelector("main")
  const target =
    (focus.preference &&
      document.querySelector(
        `[data-docs-switcher="${CSS.escape(focus.preference.name)}"][data-docs-preference-placement="${CSS.escape(focus.preference.placement)}"] [aria-haspopup="listbox"]`,
      )) ||
    (focus.id && document.getElementById(focus.id)) ||
    (main &&
      Array.from(main.querySelectorAll(focus.tag)).filter(
        (node) => node.textContent === focus.text,
      )[focus.index])
  // Leave focus the reader moved during the update.
  const active = document.activeElement
  if (active && active !== document.body && active.isConnected) return
  if (target instanceof HTMLElement || target instanceof SVGElement)
    target.focus({ preventScroll: true })
}

async function prepareStylesheets(next: Document, url: URL, signal: AbortSignal) {
  const current = Array.from(document.head.querySelectorAll<HTMLLinkElement>(stylesheets))
  const existing = new Map(current.map((link, index) => [link.href, { link, index }]))
  const staged: { link: HTMLLinkElement; media: string; before: Node | null }[] = []
  const incoming = new Set<HTMLLinkElement>()
  let before = current.at(-1)?.nextSibling ?? document.head.querySelector(nativeHeadStylesheets)
  let previousIndex = current.length
  const styles = Array.from(next.head.querySelectorAll<HTMLLinkElement>(stylesheets))
  for (const node of styles.reverse()) {
    const source = node.getAttribute("href")!
    const href = new URL(source, url).href
    const retained = existing.get(href)
    if (retained) {
      if (retained.index >= previousIndex) return
      previousIndex = retained.index
      before = retained.link
      incoming.add(retained.link)
      continue
    }
    const link = document.importNode(node, true)
    staged.push({ link, media: link.media, before })
    if (new URL(source, document.baseURI).href !== href) link.href = href
    link.media = "not all"
    before = link
  }
  const wait = new AbortController()
  const lifetime = AbortSignal.any([signal, wait.signal, AbortSignal.timeout(10_000)])
  try {
    await Promise.all(
      staged.map(
        ({ link, before }) =>
          new Promise<void>((resolve, reject) => {
            if (lifetime.aborted) return reject(lifetime.reason)
            lifetime.addEventListener("abort", () => reject(lifetime.reason), {
              once: true,
              signal: wait.signal,
            })
            link.addEventListener("load", () => resolve(), { once: true, signal: lifetime })
            link.addEventListener("error", () => reject(new Error(`Could not load ${link.href}`)), {
              once: true,
              signal: lifetime,
            })
            document.head.insertBefore(link, before)
          }),
      ),
    )
    signal.throwIfAborted()
  } catch (error) {
    for (const { link } of staged) link.remove()
    throw error
  } finally {
    wait.abort()
  }
  return () => {
    if (signal.aborted) {
      for (const { link } of staged) link.remove()
      signal.throwIfAborted()
    }
    // Moving existing stylesheet nodes can begin a new fetch and temporarily remove their rules.
    for (const { link, media } of staged) link.media = media
    for (const link of current) if (!incoming.has(link)) link.remove()
  }
}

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
      if (
        anchor.closest(
          '[data-slot="editions"], [data-docs-switcher], [data-docs-language-menu], [data-docs-resume-product], [data-docs-mobile-resume-product]',
        )
      )
        return
      const original = anchor.getAttribute("href")!
      const href = withPageContext(anchor.href)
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

  let build = identity(document)
  const scrollPositions = new Map<number, [number, number]>()
  const stateKey = "docsSdkEntry"
  let nextId = 0
  let displayed = new URL(location.href)
  window.addEventListener(managerChange, () => {
    displayed = new URL(location.href)
  })
  let request: AbortController | undefined
  let entry = markEntry()
  history.scrollRestoration = "manual"

  function markEntry(): number {
    const id = history.state?.[stateKey]
    if (typeof id === "number") {
      nextId = Math.max(nextId, id)
      return id
    }
    const assigned = ++nextId
    history.replaceState({ ...history.state, [stateKey]: assigned }, "", location.href)
    return assigned
  }

  function remember() {
    if (location.href === displayed.href) scrollPositions.set(entry, [scrollX, scrollY])
  }

  function restore(url: URL, position?: [number, number]) {
    if (position) scrollTo({ left: position[0], top: position[1], behavior: "instant" })
    else {
      const target = document.getElementById(fragment(url.hash))
      if (target) target.scrollIntoView({ behavior: "instant" })
      else scrollTo({ top: 0, behavior: "instant" })
    }
  }

  /**
   * Show `url`. A refresh resolves to the build revision it displayed, or rejects when the page cannot be replaced in
   * place, so its caller can reload; the other modes fall back to loading the page themselves.
   */
  async function change(url: URL, mode: ChangeMode = "push"): Promise<string | undefined> {
    const refresh = mode === "refresh"
    const contextChange = mode === "context"
    const preserve = refresh || contextChange
    if (mode === "push") remember()
    request?.abort()
    const controller = new AbortController()
    request = controller
    const fallback = () => {
      if (preserve) throw new Error("The updated page cannot replace the displayed one in place.")
      if (mode === "traversal" || location.href === url.href) location.reload()
      else location.assign(url.href)
    }
    try {
      const file = scoped?.contextPage(url)
      const address = file
        ? new URL((document.documentElement.dataset.docsRoot ?? "/") + file, url.origin).href
        : url.href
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
      const next = new DOMParser().parseFromString(html, "text/html")
      const incoming = next.querySelector<HTMLElement>("[data-docs-layout]")
      const nextSearch = next.querySelector("[data-docs-search]")
      const search = document.querySelector("[data-docs-search]")
      const currentNav = Array.from(document.querySelectorAll<HTMLElement>("[data-docs-nav]"))
      const nextNav = new Map(
        Array.from(next.querySelectorAll<HTMLElement>("[data-docs-nav]"), (node) => [
          node.dataset.docsNav,
          node,
        ]),
      )
      if (
        !incoming?.querySelector(":scope > main") ||
        !next.documentElement.hasAttribute("data-docs-soft-navigation") ||
        next.documentElement.dataset.docsPreset !== document.documentElement.dataset.docsPreset ||
        next.documentElement.lang !== document.documentElement.lang ||
        styleHrefs(next, nativeHeadStylesheets) !== styleHrefs(document, nativeHeadStylesheets) ||
        // A rebuild names a new revision and may restyle the page, but a new client script needs a reload.
        (refresh ? clientScript(next) !== clientScript(document) : identity(next) !== build) ||
        next.body.dataset.docsLabels !== document.body.dataset.docsLabels ||
        externalControls(document) ||
        externalControls(next) ||
        currentNav.length !== nextNav.size ||
        currentNav.some((node) => !nextNav.has(node.dataset.docsNav))
      ) {
        fallback()
        return
      }
      const state = preserve ? captureState(layout!) : undefined
      if (styleHrefs(next) !== styleHrefs(document)) {
        const commitStyles = await prepareStylesheets(next, url, controller.signal)
        if (!commitStyles) {
          fallback()
          return
        }
        commitStyles()
      }

      canonicalContextUrl(url, next)
      const preferenceChanged = displayed.search !== url.search
      options.beforeChange(preserve)
      if (mode === "push") history.pushState({ [stateKey]: ++nextId }, "", url.href)
      else if (refresh && url.href !== location.href)
        history.replaceState(history.state, "", url.href)
      entry = markEntry()
      displayed = url
      for (const node of currentNav)
        patchChildren(node, Array.from(nextNav.get(node.dataset.docsNav)!.childNodes))
      // A rebuild may have changed the search index under the same URL.
      let searchChanged = preferenceChanged || refresh
      if (search && nextSearch)
        for (const name of [
          "data-docs-context",
          "data-docs-search-scope",
          "data-docs-search-product",
          "data-docs-search-product-title",
          "data-docs-search-index",
        ]) {
          const value = nextSearch.getAttribute(name)
          if (value === search.getAttribute(name)) continue
          searchChanged = true
          if (value === null) search.removeAttribute(name)
          else search.setAttribute(name, value)
        }
      if (state) applyDisclosures(incoming, state)
      for (const node of layout!.querySelectorAll(pageRegion)) node.remove()
      layout!.append(...Array.from(incoming.querySelectorAll(pageRegion)))
      const layoutName = incoming.getAttribute("data-layout")
      if (layoutName === null) layout!.removeAttribute("data-layout")
      else layout!.setAttribute("data-layout", layoutName)
      for (const node of document.head.querySelectorAll(metadata)) node.remove()
      document.head.append(...next.head.querySelectorAll(metadata))
      const main = layout!.querySelector("main")!
      main.tabIndex = -1
      if (state) {
        const revision = next.querySelector<HTMLMetaElement>(buildMeta)?.content
        const meta = document.head.querySelector<HTMLMetaElement>(buildMeta)
        if (meta && revision !== undefined) meta.content = revision
        build = identity(document)
        const restoreScroll = () =>
          scrollTo({ left: state.scroll[0], top: state.scroll[1], behavior: "instant" })
        restoreScroll()
        await options.afterChange(searchChanged || contextChange, refresh)
        if (controller.signal.aborted) return revision
        // Enhancers replace server markup, so focus and scroll return once they finish.
        restoreFocus(layout!, state.focus)
        restoreScroll()
        return revision
      }
      main.focus({ preventScroll: true })
      restore(url, mode === "traversal" ? scrollPositions.get(entry) : undefined)
      void options.afterChange(searchChanged, false)
    } catch (error) {
      if (controller.signal.aborted) return
      if (refresh) throw error
      console.error("Could not complete documentation navigation.", error)
      fallback()
    } finally {
      if (request === controller) request = undefined
    }
  }

  let running: Promise<unknown> | undefined
  function run(url: URL, mode: ChangeMode) {
    const task = change(url, mode)
    running = task
    void task
      .catch(() => {})
      .finally(() => {
        if (running === task) running = undefined
      })
    return task
  }

  // `docs dev` rebuilt the displayed page: show it in place once any navigation in progress settles.
  addEventListener("docs:dev-update", (event) => {
    const { detail } = event as DevUpdate
    if (typeof detail?.done !== "function") return
    event.preventDefault()
    detail.done(
      (async () => {
        while (running) await running.catch(() => {})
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
    if (!isInternalPage(url)) return
    event.preventDefault()
    void run(url, "push")
  })
  addEventListener("scroll", remember, { passive: true })
  addEventListener("popstate", () => {
    const url = new URL(location.href)
    if (url.pathname !== displayed.pathname || url.search !== displayed.search)
      void run(url, "traversal")
    else {
      request?.abort()
      displayed = url
      entry = markEntry()
      restore(url, scrollPositions.get(entry))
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
  window.addEventListener(managerChange, () => {
    void syncContext().catch((error) =>
      console.error("Could not load the selected reading context.", error),
    )
  })
  return { navigate, syncContext }
}
