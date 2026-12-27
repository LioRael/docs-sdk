import { clientLabelsSource } from "@docs-sdk-dev/web/internal/labels-runtime"
import { prepareTabPreviews } from "./tab-preview.ts"
import { placeSiteAppearance } from "./appearance-placement.ts"
import { patchChildren } from "./navigation-tree.ts"
import { moveSiteReading, siteReadingPosition } from "./site-reading.ts"
import { documentMotion } from "virtual:docs-client-features"

const activeMotion = new WeakMap<HTMLElement, () => void>()
const builds = new WeakMap<HTMLElement, string>()

async function prepareRouteMotion(
  layout: HTMLElement,
  mode: "push" | "traversal" | "refresh" | "context",
  differentPage: boolean,
  animate: boolean,
) {
  if (!documentMotion) return
  const trigger =
    mode === "refresh"
      ? "preview-update"
      : mode === "context"
        ? "context"
        : differentPage
          ? "template-navigation"
          : undefined
  const current = layout.querySelector<HTMLElement>("main[data-docs-motion]")
  if (!trigger || !current) return
  if (current.dataset.docsMotion === "context" && (trigger !== "context" || !animate)) return
  const motion = await documentMotion()
  return (next: Document, request: AbortSignal) => {
    const effect = motion.contextMotion(
      current,
      next.querySelector("[data-docs-layout] > main"),
      trigger,
      trigger !== "context" || animate,
    )
    if (!effect) return
    const controller = new AbortController()
    const signal = AbortSignal.any([request, controller.signal])
    return {
      stop: () => controller.abort(),
      align: effect.alignReading,
      play(preserve: boolean) {
        if (preserve) {
          effect.alignReading()
          effect.trackReading(signal)
        }
        effect.play(signal)
        if (preserve) return siteReadingPosition()
      },
    }
  }
}

const pageRegion = ":scope > [data-docs-page-region]"
const externalControls = (page: Document) =>
  Array.from(page.querySelectorAll("[data-docs-switcher]")).some(
    (node) => !node.closest("main, [data-docs-nav]"),
  )
const metadata =
  'title, meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], meta[name="robots"], script[data-docs-metadata], link[rel="canonical"], link[hreflang], link[rel="alternate"][type="text/markdown"], link[data-docs-native-client], script[data-docs-island-resources], script[data-docs-context-contract], meta[data-docs-mermaid], style[data-docs-scoped-tokens]'
const stylesheets =
  "link[data-docs-style], link[data-docs-native-style], link[data-docs-example-style], link[data-docs-scoped-style]"
const nativeHeadStylesheets = "link[data-docs-native-head-style]"
const shellStylesheets = "link[data-docs-style]:not([data-docs-page-style])"
const buildMeta = 'meta[name="docs-build"]'
const client = (page: Document) =>
  page.querySelector("script[data-docs-client]")?.getAttribute("src")
const identity = (page: Document) =>
  JSON.stringify([
    page.querySelector<HTMLMetaElement>(buildMeta)?.content,
    client(page),
    ...Array.from(page.head.querySelectorAll(shellStylesheets), (link) =>
      link.getAttribute("href"),
    ),
  ])
const styleHrefs = (page: Document, selector = stylesheets) =>
  JSON.stringify(
    Array.from(page.head.querySelectorAll(selector), (link) => link.getAttribute("href")),
  )

export async function prepareRoute(
  html: string,
  layout: HTMLElement,
  url: URL,
  signal: AbortSignal,
  mode: Parameters<typeof prepareRouteMotion>[1],
  previousPath: string,
  animate: boolean,
) {
  const next = new DOMParser().parseFromString(html, "text/html")
  const preserve = mode === "refresh" || mode === "context"
  const build = builds.get(layout) ?? identity(document)
  builds.set(layout, build)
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
    next.documentElement.dataset.docsSkin !== document.documentElement.dataset.docsSkin ||
    next.documentElement.lang !== document.documentElement.lang ||
    next.documentElement.dataset.docsScopedShell !==
      document.documentElement.dataset.docsScopedShell ||
    styleHrefs(next, nativeHeadStylesheets) !== styleHrefs(document, nativeHeadStylesheets) ||
    (mode === "refresh" ? client(next) !== client(document) : identity(next) !== build) ||
    clientLabelsSource(next) !== clientLabelsSource(document) ||
    externalControls(document) ||
    externalControls(next) ||
    currentNav.length !== nextNav.size ||
    currentNav.some((node) => !nextNav.has(node.dataset.docsNav))
  )
    return

  prepareTabPreviews(next, url.searchParams)
  const state = preserve ? captureState(layout) : undefined
  const motionReady = layout.querySelector("main[data-docs-motion]")
    ? prepareRouteMotion(layout, mode, previousPath !== url.pathname, animate).catch(
        () => undefined,
      )
    : undefined
  let commitStyles: (() => void) | undefined
  if (styleHrefs(next) !== styleHrefs(document)) {
    commitStyles = await prepareStylesheets(next, url, signal, stylesheets, nativeHeadStylesheets)
    if (!commitStyles) return
  }
  const prepareMotion = await motionReady
  if (signal.aborted) return
  const motion = prepareMotion?.(next, signal)
  return {
    next,
    state,
    preserveReading() {
      const revision = next.querySelector<HTMLMetaElement>(buildMeta)?.content
      const meta = document.head.querySelector<HTMLMetaElement>(buildMeta)
      if (meta && revision !== undefined) meta.content = revision
      builds.set(layout, identity(next))
      moveSiteReading(state!.scroll)
      const position = motion?.play(true) ?? state!.scroll
      return {
        revision,
        restore() {
          restoreFocus(layout, state!.focus)
          moveSiteReading(position)
          motion?.align()
        },
      }
    },
    play() {
      motion?.play(false)
    },
    commit() {
      activeMotion.get(layout)?.()
      activeMotion.delete(layout)
      if (motion) activeMotion.set(layout, motion.stop)
      // Keep the outgoing page styled until its replacement can paint in the same frame.
      commitStyles?.()
      for (const node of currentNav)
        patchChildren(node, Array.from(nextNav.get(node.dataset.docsNav)!.childNodes))
      // A rebuild may have changed the search index under the same URL.
      let searchAttributesChanged = false
      if (search && nextSearch)
        for (const name of [
          "data-docs-context",
          "data-docs-search-scope",
          "data-docs-search-product",
          "data-docs-search-product-title",
          "data-docs-search-products",
          "data-docs-search-filter-placement",
          "data-docs-search-index",
        ]) {
          const value = nextSearch.getAttribute(name)
          if (value === search.getAttribute(name)) continue
          searchAttributesChanged = true
          if (value === null) search.removeAttribute(name)
          else search.setAttribute(name, value)
        }
      if (state) applyOpenPanels(incoming, state)
      placeSiteAppearance(incoming)
      for (const node of layout.querySelectorAll(pageRegion)) node.remove()
      layout.append(...Array.from(incoming.querySelectorAll(pageRegion)))
      const layoutName = incoming.getAttribute("data-layout")
      if (layoutName === null) layout.removeAttribute("data-layout")
      else layout.setAttribute("data-layout", layoutName)
      for (const node of document.head.querySelectorAll(metadata)) node.remove()
      document.head.append(...next.head.querySelectorAll(metadata))
      const main = layout.querySelector("main")!
      return { main, searchAttributesChanged }
    },
  }
}

const accordionHosts = "[data-docs-accordions]"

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
  exampleCode: Map<string, boolean[]>
}

const plainDetails = (scope: ParentNode) =>
  Array.from(scope.querySelectorAll("details")).filter(
    (details) => !details.closest(accordionHosts),
  )

const exampleCodeOpen = "data-docs-example-code-open"

function pageExamples(scope: ParentNode) {
  const groups = new Map<string, HTMLElement[]>()
  for (const host of scope.querySelectorAll<HTMLElement>(
    "[data-docs-example-name]:not([data-docs-example] [data-docs-example-name])",
  )) {
    const section = host.closest<HTMLElement>("[data-docs-context-section]")
    const key = JSON.stringify([section?.dataset.docsContextSection, host.dataset.docsExampleName])
    const group = groups.get(key)
    if (group) group.push(host)
    else groups.set(key, [host])
  }
  return groups
}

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
    scroll: siteReadingPosition(),
    focus,
    accordions,
    details: main ? plainDetails(main).map((details) => details.open) : undefined,
    exampleCode: new Map(
      Array.from(pageExamples(layout), ([key, hosts]) => [
        key,
        hosts.map((host) => host.hasAttribute(exampleCodeOpen)),
      ]),
    ),
  }
}

/** Restore open content panels before mounting the incoming page. */
function applyOpenPanels(incoming: HTMLElement, state: PageState) {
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
  for (const [key, hosts] of pageExamples(incoming)) {
    const open = state.exampleCode.get(key)
    if (open?.length !== hosts.length) continue
    hosts.forEach((host, index) => host.toggleAttribute(exampleCodeOpen, open[index]))
  }
}

export function restoreFocus(layout: HTMLElement, focus: PageState["focus"]) {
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

async function prepareStylesheets(
  next: Document,
  url: URL,
  signal: AbortSignal,
  stylesheets: string,
  nativeHeadStylesheets: string,
) {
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
  const discard = () => {
    for (const { link } of staged) link.remove()
  }
  signal.addEventListener("abort", discard, { once: true })
  return () => {
    signal.removeEventListener("abort", discard)
    signal.throwIfAborted()
    // Changing the link's media attribute can refetch the CSS in WebKit. Activate
    // the loaded rules in place before removing the previous page's styles.
    for (const { link, media } of staged) {
      if (link.sheet) link.sheet.media.mediaText = media || "all"
      else link.media = media
    }
    // Activated Vite example modules reuse the stylesheets that were loaded for their first frame.
    for (const link of current)
      if (!incoming.has(link) && !link.hasAttribute("data-docs-example-style")) link.remove()
  }
}
