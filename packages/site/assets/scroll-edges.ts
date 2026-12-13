import { syncHeadingPermalinks } from "./heading-permalinks.ts"
import { outlineRange } from "virtual:docs-client-features"

import type { EnhanceChrome } from "./mount-chrome.ts"
import { siteReadingPane } from "./site-reading.ts"

function mount(signal: AbortSignal) {
  const layout = document.querySelector<HTMLElement>("[data-docs-layout]")
  const article = siteReadingPane()
  if (!layout || !article) return

  const rail = layout.querySelector<HTMLElement>(":scope > .ui-sidebar-rail")
  const list = rail?.querySelector<HTMLElement>(".sidebar")
  const articleEdges = edge("article")
  const sidebarEdges = edge("sidebar")
  let sidebar: HTMLElement | undefined
  layout.append(articleEdges, sidebarEdges)

  const place = (overlay: HTMLElement, scroller: HTMLElement, frame: DOMRect) => {
    const rect = scroller.getBoundingClientRect()
    overlay.hidden = !scroller.clientWidth || !scroller.clientHeight
    overlay.style.inset = `${rect.top - frame.top + scroller.clientTop}px auto auto ${rect.left - frame.left + scroller.clientLeft}px`
    overlay.style.width = `${scroller.clientWidth}px`
    overlay.style.height = `${scroller.clientHeight}px`
    updateEdges(overlay, scroller)
  }
  const header = document.querySelector<HTMLElement>("body > .bar")
  const resize = new ResizeObserver(() => {
    const root = document.documentElement
    if (
      header &&
      (root.dataset.docsSections === "vertical" ||
        root.dataset.docsSelectorStyle === "group" ||
        root.dataset.docsAppearancePlacement === "header") &&
      root.dataset.docsHeader !== "top" &&
      root.dataset.docsHeader !== "hidden"
    )
      layout.style.setProperty("--islands-sidebar-header-space", `${header.offsetHeight + 10}px`)
    else layout.style.removeProperty("--islands-sidebar-header-space")
    const frame = layout.getBoundingClientRect()
    place(articleEdges, article, frame)
    sidebar = list && getComputedStyle(list).overflowY === "auto" ? list : undefined
    sidebarEdges.dataset.region = sidebar === list ? "list" : "sidebar"
    if (sidebar) place(sidebarEdges, sidebar, frame)
    else sidebarEdges.hidden = true
  })
  for (const element of [
    layout,
    header,
    article,
    ...article.children,
    rail,
    list,
    list?.querySelector(".nav-desktop"),
  ])
    if (element) resize.observe(element)

  article.addEventListener("scroll", () => updateEdges(articleEdges, article), {
    passive: true,
    signal,
  })
  for (const element of [rail, list])
    element?.addEventListener(
      "scroll",
      () => {
        if (element === sidebar) updateEdges(sidebarEdges, element)
      },
      { passive: true, signal },
    )
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect()
      layout.style.removeProperty("--islands-sidebar-header-space")
      articleEdges.remove()
      sidebarEdges.remove()
    },
    { once: true },
  )
}

function edge(region: string) {
  const element = document.createElement("div")
  element.className = "islands-scroll-edges"
  element.dataset.region = region
  element.setAttribute("aria-hidden", "true")
  return element
}

function updateEdges(overlay: HTMLElement, scroller: HTMLElement) {
  const offset = scroller.scrollTop
  const limit = scroller.scrollHeight - scroller.clientHeight
  overlay.toggleAttribute("data-before", limit > 1 && offset > 1)
  overlay.toggleAttribute("data-after", limit > 1 && limit - offset > 1)
}

export function mountSiteChrome(signal: AbortSignal, enhance: EnhanceChrome) {
  syncHeadingPermalinks()
  const root = document.documentElement
  let chrome: AbortController | undefined
  let footerMounted = false
  const syncChrome = () => {
    if (!root.hasAttribute("data-docs-islands-theme")) {
      chrome?.abort()
      chrome = undefined
      footerMounted = false
      return
    }
    if (!chrome) {
      const active = (chrome = new AbortController())
      mount(active.signal)
      if (outlineRange && document.querySelector("[data-docs-outline-range]"))
        enhance(outlineRange(), ({ mountOutlineRange }) => {
          if (!active.signal.aborted) mountOutlineRange(active.signal)
        })
    }
    if (
      !footerMounted &&
      (root.dataset.docsFooter === "scroll" || root.dataset.docsMobileFooter === "scroll")
    ) {
      footerMounted = true
      const active = chrome
      enhance(import("./scroll-footer.ts"), ({ mount }) => {
        if (!active.signal.aborted) mount(active.signal)
      })
    }
  }
  const observer = new MutationObserver(syncChrome)
  observer.observe(root, {
    attributeFilter: ["data-docs-islands-theme", "data-docs-footer", "data-docs-mobile-footer"],
  })
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect()
      chrome?.abort()
    },
    { once: true },
  )
  syncChrome()
}
