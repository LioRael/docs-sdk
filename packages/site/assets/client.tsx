import { loadDimensions, scoped, withPageContext } from "./package-manager.ts"
import {
  loadThemeClient,
  themeClientOnReading,
  themePluginClients,
} from "virtual:docs-theme-client"
import * as features from "virtual:docs-client-features"
import loadNativeClient from "virtual:docs-native-client"
import { syncHeadingPermalinks } from "./heading-permalinks.ts"
import { mountRoutes } from "./routes.ts"
import { syncAppearance } from "./preference.ts"
import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"
import type { IslandScheduling } from "./island-plan.ts"

const agentMode =
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  new URLSearchParams(location.search).get("agent") === "1"
const container = document.querySelector<HTMLElement>("[data-docs-search]")
let navigation: typeof import("./navigation.tsx") | undefined
let registerPlayground: ReturnType<typeof import("./agent.ts").connect> | undefined
let lifecycle: AbortController | undefined
let displayedProduct: string | undefined
const loadExamples = features.examples

async function mountPage(initial = false, refresh = false) {
  const controller = new AbortController()
  lifecycle = controller
  const { signal } = controller
  const enhancements: Promise<unknown>[] = []
  const enhance = <Module,>(module: Promise<Module>, mount: (module: Module) => void) => {
    enhancements.push(
      module
        .then((loaded) => {
          if (!signal.aborted) mount(loaded)
        })
        .catch(report),
    )
  }
  const examples = document.querySelector("[data-docs-example]") ? loadExamples?.() : undefined
  // The module can start downloading before the page context is ready.
  void examples?.catch(() => {})
  if (document.querySelector("[data-docs-header-menu]"))
    enhance(import("./header-menu.tsx"), ({ mountHeaderMenus }) => mountHeaderMenus(signal))
  if (document.querySelector("[data-docs-toc]"))
    enhance(import("./outline.ts"), ({ mount }) => mount(signal))
  const root = document.documentElement
  if (root.hasAttribute("data-docs-islands-site")) {
    syncHeadingPermalinks()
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
        enhance(import("./scroll-edges.ts"), ({ mount }) => {
          if (!active.signal.aborted) mount(active.signal)
        })
        if (features.outlineRange && document.querySelector("[data-docs-outline-range]"))
          enhance(features.outlineRange(), ({ mountOutlineRange }) => {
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
  const setupScheduling = async () => {
    if (!features.islandPlan || !features.islandPreloader) return
    const [plan, { createIslandPreloader }] = await Promise.all([
      features.islandPlan(),
      features.islandPreloader(),
    ])
    if (!signal.aborted) return { plan, preloader: createIslandPreloader(document, { signal }) }
  }
  let scheduling: IslandScheduling | undefined
  const hasResources = !!document.head.querySelector("[data-docs-island-resources]")
  let schedulingSetup = hasResources ? setupScheduling() : undefined
  void schedulingSetup?.catch(() => {})
  const bridge =
    features.contextBridge &&
    document.querySelector("[data-docs-context-bridge]") &&
    (await features.contextBridge()).createPageBridge
  if (signal.aborted) return
  const session = bridge ? await bridge(signal) : undefined
  if (signal.aborted) return
  const context = session?.bridge
  if (features.dimensionControls && scoped && document.querySelector("[data-docs-switcher]")) {
    const { mount } = await features.dimensionControls()
    if (signal.aborted) return
    await mount(scoped, signal)
  }
  if (signal.aborted) return
  if (loadNativeClient) {
    const native = document.querySelector<HTMLElement>("[data-docs-native-module]")
    const entry =
      native && document.head.querySelector<HTMLLinkElement>("link[data-docs-native-client]")
    if (entry) {
      await loadNativeClient(entry.href)
        .then((module) => {
          if (!signal.aborted) return module.mount(native, signal, initial, context)
        })
        .catch(report)
    }
    if (signal.aborted) return
  }
  if (session) session.activate()
  else if (scoped && features.persistence) {
    const { sitePersistence } = await features.persistence()
    const persistence = await sitePersistence()
    if (signal.aborted) return
    void persistence.restore()
  }
  const hasIslandSnapshots = !!document.querySelector("[data-docs-ssr-markup]")
  const themeClient =
    themeClientOnReading || hasIslandSnapshots
      ? loadThemeClient?.().catch((error) => {
          report(error)
          return undefined
        })
      : undefined
  if (themeClient)
    void themeClient
      .then((module) => {
        if (!signal.aborted) module?.mountTheme?.(document, signal)
      })
      .catch(report)
  const previous = displayedProduct
  const product = themePluginClients?.length
    ? document.querySelector<HTMLElement>("[data-docs-search-product]")?.dataset.docsSearchProduct
    : undefined
  displayedProduct = product
  let listeners: Map<DocumentationClientEvents["channel"], DocumentationClientEvents> | undefined
  function reportCopy(format: "code" | "markdown") {
    if (!listeners) return
    for (const binding of listeners.values()) {
      try {
        const subject = binding.subject?.()
        void binding.channel.emit(
          "content.copied",
          subject ? { format, subject } : { format },
          binding,
        )
      } catch (error) {
        report(error)
      }
    }
  }
  if (themePluginClients)
    for (const [id, load] of themePluginClients)
      if (document.querySelector(`[data-docs-plugin="${id}"]`))
        enhance(load(), (module) => {
          module.mountTheme?.(document, signal)
          if (document.documentElement.hasAttribute("data-docs-request-authorized")) return
          const binding = module.documentationEvents?.(document, signal)
          if (binding?.visibility !== "public" || listeners?.has(binding.channel)) return
          const options = {
            ...binding,
            signal: binding.signal ? AbortSignal.any([binding.signal, signal]) : signal,
          }
          listeners ??= new Map()
          listeners.set(binding.channel, options)
          if (!refresh && previous && product && product !== previous) {
            const subject = options.subject?.()
            if (subject)
              void options.channel.emit(
                "product.switched",
                { subject, from: previous, product },
                options,
              )
          }
        })
  if (document.querySelector("details[data-slot=edition-list]")) {
    navigation ??= await import("./navigation.tsx")
    if (signal.aborted) return
    navigation.enhanceEditions(signal)
  }
  if (features.fumadocsToc && document.querySelector("[data-fumadocs-toc]")) {
    void features
      .fumadocsToc()
      .then((module) => {
        if (!signal.aborted) module.mount(signal)
      })
      .catch(report)
  }
  if (features.accordions && document.querySelector("[data-docs-accordions]"))
    enhance(features.accordions(), ({ mount }) => mount(signal))
  if (features.tabs && document.querySelector("ul[data-docs-tabs],[data-docs-bound-case]"))
    enhance(features.tabs(), ({ mount }) => mount(signal, context))
  if (features.navigationPrefetch && document.querySelector("a[data-docs-prefetch]"))
    enhance(features.navigationPrefetch(), ({ watchNextResources }) =>
      watchNextResources(signal, () => (schedulingSetup ??= setupScheduling()), report),
    )
  if (hasResources) {
    schedulingSetup ??= setupScheduling()
    const setup = await schedulingSetup
    if (!setup || signal.aborted) return
    const resources = setup.plan.readIslandResources(document)
    if (resources) scheduling = { resources, preloader: setup.preloader }
  }
  if (examples)
    enhance(examples, (module) =>
      module.mount(signal, registerPlayground, context, document, scheduling),
    )
  if (features.islands && document.querySelector("[data-docs-island]")) {
    const [module, custom] = await Promise.all([
      features.islands(),
      hasIslandSnapshots ? themeClient : undefined,
    ])
    if (signal.aborted) return
    module.mount(signal, document, context, scheduling, custom?.islandLoaders)
  }
  if (features.externalPage && document.querySelector('[data-docs-widget="external-page"]'))
    enhance(features.externalPage(), ({ mount }) => mount(signal))
  if (features.apiRequest && document.querySelector('[data-docs-widget="api-request"]'))
    enhance(features.apiRequest(), ({ mount }) => mount(signal))
  if (features.imageZoom && document.querySelector("[data-docs-image-zoom]"))
    enhance(features.imageZoom(), ({ mount }) => mount(signal))
  if (features.twoslash && document.querySelector("pre[data-docs-twoslash] [data-docs-type]"))
    enhance(features.twoslash(), ({ mount }) => mount(signal))
  if (features.askAi && document.querySelector("[data-docs-ask-ai]"))
    enhance(features.askAi(), ({ mount }) => mount(signal))
  if (features.banner && document.querySelector("[data-docs-banner-dismiss]"))
    enhance(features.banner(), ({ mount }) => mount(signal))
  if (features.pageCopy && document.querySelector("[data-docs-copy-page]"))
    enhance(features.pageCopy(), ({ mount }) =>
      mount(signal, themePluginClients?.length ? () => reportCopy("markdown") : undefined),
    )
  if (features.codeCopy && document.querySelector(".prose pre"))
    enhance(features.codeCopy(), ({ mount }) =>
      mount(signal, undefined, themePluginClients?.length ? () => reportCopy("code") : undefined),
    )
  const diagrams = document.querySelector<HTMLMetaElement>("meta[data-docs-mermaid]")
  if (features.diagrams && diagrams)
    enhance(features.diagrams(), ({ mount }) => mount(diagrams.content, signal))
  await Promise.all(enhancements)
  if (!signal.aborted) window.dispatchEvent(new Event("docs:reading-ready"))
}

function report(error: unknown) {
  if (document.visibilityState === "visible")
    console.error("Could not enhance the documentation page.", error)
}

async function start() {
  if (document.querySelector("[data-docs-example]")) void loadExamples?.().catch(() => {})
  let navigate: ReturnType<typeof mountRoutes>["navigate"] = (href, context) =>
    location.assign(withPageContext(href, context))
  const controls = import("./shell-controls.ts")
    .then((module) =>
      module.mountShellControls(
        container,
        (href, context) => navigate(href, context),
        agentMode || document.documentElement.dataset.docsSkin === "fumadocs",
        report,
      ),
    )
    .catch(report)
  let search: Awaited<typeof controls>
  void controls.then((mounted) => {
    search = mounted
    search?.update()
  })
  const dimensions = loadDimensions(features.dimensions).catch(report)
  const enhanceNavigation = () => {
    if (navigation) return
    const present =
      document.querySelector("[data-docs-rail-toggle]") ||
      [...document.querySelectorAll<HTMLElement>("details.nav-folder, details.nav-mobile")].some(
        (element) => element.getClientRects().length,
      )
    if (!present) return
    void import("./navigation.tsx")
      .then((module) => {
        if (navigation) return
        navigation = module
        navigation.mount()
      })
      .catch(report)
  }
  enhanceNavigation()
  window.addEventListener("resize", enhanceNavigation, { passive: true })
  await dimensions
  search?.update()
  const routes = mountRoutes({
    beforeChange(refresh) {
      lifecycle?.abort()
      // A `docs dev` update keeps the menus and search the reader has open.
      if (refresh) return
      if (navigation) navigation.closeNavigation()
      else document.querySelector("details.nav-mobile[open]")?.removeAttribute("open")
      search?.close()
    },
    afterChange(searchChanged, refresh) {
      if (refresh) search?.reset()
      if (searchChanged) search?.update()
      enhanceNavigation()
      navigation?.enhanceFolders()
      navigation?.revealCurrent()
      return mountPage(false, refresh).catch(report)
    },
  })
  navigate = routes.navigate
  if (agentMode) registerPlayground = (await import("./agent.ts")).connect(navigate)
  await routes
    .syncContext()
    .then((updated) => {
      if (!updated) return mountPage(true)
    })
    .catch((error) => {
      report(error)
      return mountPage(true)
    })
}

syncAppearance()
void start().catch(report)
