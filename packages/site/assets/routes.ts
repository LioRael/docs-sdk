import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { canonicalContextUrl, managerChange, withPageContext } from "./package-manager.ts"
import { fragment } from "./fragment.ts"
import { patchChildren } from "./navigation-tree.ts"

const pageRegion = ":scope > [data-docs-page-region]"
const externalControls = (page: Document) =>
  Array.from(page.querySelectorAll("[data-docs-switcher]")).some((node) => !node.closest("main"))
const metadata =
  'title, meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], meta[name="robots"], script[data-docs-metadata], link[rel="canonical"], link[hreflang], link[rel="alternate"][type="text/markdown"], link[data-docs-native-client], script[data-docs-island-resources]'
const identity = (page: Document) =>
  JSON.stringify([
    page.querySelector<HTMLMetaElement>('meta[name="docs-build"]')?.content,
    page.querySelector("script[data-docs-client]")?.getAttribute("src"),
    ...Array.from(
      page.querySelectorAll('link[rel="stylesheet"]:not([data-docs-native-style])'),
      (link) => link.getAttribute("href"),
    ),
  ])

export function mountRoutes(options: {
  beforeChange: () => void
  afterChange: (searchChanged: boolean) => void
}): (href: string, context?: Record<string, string>) => void {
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
    return (href, context) => location.assign(withPageContext(href, context))

  const build = identity(document)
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

  async function change(url: URL, traversal = false) {
    if (!traversal) remember()
    request?.abort()
    const controller = new AbortController()
    request = controller
    const fallback = () =>
      traversal || location.href === url.href ? location.reload() : location.assign(url.href)
    try {
      const response = await fetch(url.href, {
        signal: controller.signal,
        headers: { Accept: "text/html" },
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
        identity(next) !== build ||
        next.body.dataset.docsLabels !== document.body.dataset.docsLabels ||
        externalControls(document) ||
        externalControls(next) ||
        currentNav.length !== nextNav.size ||
        currentNav.some((node) => !nextNav.has(node.dataset.docsNav))
      ) {
        fallback()
        return
      }

      canonicalContextUrl(url, next)
      const preferenceChanged = displayed.search !== url.search
      options.beforeChange()
      if (!traversal) history.pushState({ [stateKey]: ++nextId }, "", url.href)
      entry = markEntry()
      displayed = url
      for (const node of currentNav)
        patchChildren(node, Array.from(nextNav.get(node.dataset.docsNav)!.childNodes))
      let searchChanged = preferenceChanged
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
      for (const node of layout!.querySelectorAll(pageRegion)) node.remove()
      layout!.append(...Array.from(incoming.querySelectorAll(pageRegion)))
      const layoutName = incoming.getAttribute("data-layout")
      if (layoutName === null) layout!.removeAttribute("data-layout")
      else layout!.setAttribute("data-layout", layoutName)
      for (const node of document.head.querySelectorAll(metadata)) node.remove()
      document.head.append(...next.head.querySelectorAll(metadata))
      for (const node of document.head.querySelectorAll("[data-docs-native-style]")) node.remove()
      document.head.append(...next.head.querySelectorAll("[data-docs-native-style]"))
      const diagram = next.head.querySelector<HTMLScriptElement>("script[data-docs-mermaid]")
      if (diagram && !document.head.querySelector("script[data-docs-mermaid]")) {
        const script = document.createElement("script")
        script.dataset.docsMermaid = ""
        script.src = diagram.getAttribute("src")!
        document.head.append(script)
      }

      const main = layout!.querySelector("main")!
      main.tabIndex = -1
      main.focus({ preventScroll: true })
      restore(url, traversal ? scrollPositions.get(entry) : undefined)
      options.afterChange(searchChanged)
    } catch (error) {
      if (controller.signal.aborted) return
      console.error("Could not complete documentation navigation.", error)
      fallback()
    } finally {
      if (request === controller) request = undefined
    }
  }

  function navigate(href: string, context?: Record<string, string>) {
    const url = new URL(withPageContext(href, context), location.href)
    if (isInternalPage(url)) void change(url)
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
    void change(url)
  })
  addEventListener("scroll", remember, { passive: true })
  addEventListener("popstate", () => {
    const url = new URL(location.href)
    if (url.pathname !== displayed.pathname || url.search !== displayed.search)
      void change(url, true)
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
  return navigate
}
