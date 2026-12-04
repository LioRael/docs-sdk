import { loadDimensions, scoped } from "./package-manager.ts"
import {
  loadThemeClient,
  themeClientOnReading,
  themePluginClients,
} from "virtual:docs-theme-client"
import loadNativeClient from "virtual:docs-native-client"
import { mountRoutes } from "./routes.ts"
import { syncAppearance } from "./preference.ts"
import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"
import type { IslandScheduling } from "./island-plan.ts"
import type { IslandResource } from "@docs-sdk-dev/web/islands"
import type { mountSearch } from "./search.tsx"

const agentMode =
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  new URLSearchParams(location.search).get("agent") === "1"
const container = document.querySelector<HTMLElement>("[data-docs-search]")
let navigation: typeof import("./navigation.tsx") | undefined
let search: Awaited<ReturnType<typeof mountSearch>> | undefined
let registerPlayground: ReturnType<typeof import("./agent.ts").connect> | undefined
let lifecycle: AbortController | undefined
let displayedProduct: string | undefined
const loadExamples = () => import("./examples.tsx")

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
  const examples = document.querySelector("[data-docs-example]") ? loadExamples() : undefined
  // The module can start downloading before the page context is ready.
  void examples?.catch(() => {})
  if (document.querySelector("[data-docs-header-menu]"))
    enhance(import("./header-menu.tsx"), ({ mountHeaderMenus }) => mountHeaderMenus(signal))
  if (document.querySelector("[data-docs-toc]"))
    enhance(import("./outline.ts"), ({ mount }) => mount(signal))
  const setupScheduling = async () => {
    const [plan, { createIslandPreloader }] = await Promise.all([
      import("./island-plan.ts"),
      import("@docs-sdk-dev/web/islands"),
    ])
    if (!signal.aborted) return { plan, preloader: createIslandPreloader(document, { signal }) }
  }
  let scheduling: IslandScheduling | undefined
  const hasResources = !!document.head.querySelector("[data-docs-island-resources]")
  let schedulingSetup = hasResources ? setupScheduling() : undefined
  void schedulingSetup?.catch(() => {})
  const bridge =
    document.querySelector("[data-docs-context-bridge]") &&
    (await import("./context-bridge.ts")).createPageBridge
  if (signal.aborted) return
  const session = bridge ? await bridge(signal) : undefined
  if (signal.aborted) return
  const context = session?.bridge
  if (scoped && document.querySelector("[data-docs-switcher]")) {
    const { mount } = await import("./dimension-controls.tsx")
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
  else if (scoped) {
    const { sitePersistence } = await import("./browser-persistence.ts")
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
  const product = themePluginClients.length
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
  if (document.querySelector("[data-fumadocs-toc]")) {
    void import("./fumadocs-toc.ts")
      .then((module) => {
        if (!signal.aborted) module.mount(signal)
      })
      .catch(report)
  }
  if (document.querySelector("[data-docs-accordions]"))
    enhance(import("./accordions.tsx"), ({ mount }) => mount(signal))
  if (document.querySelector("ul[data-docs-tabs],[data-docs-bound-case]"))
    enhance(import("./tabs.tsx"), ({ mount }) => mount(signal, context))
  const next = document.querySelector<HTMLAnchorElement>("a[data-docs-prefetch]")
  if (next?.dataset.docsPrefetch) {
    const raw = next.dataset.docsPrefetch
    const warm = () => {
      schedulingSetup ??= setupScheduling()
      void schedulingSetup
        .then((setup) => {
          if (!setup || signal.aborted) return
          const resource = setup.plan.mountedIslandResource(
            document.documentElement.dataset.docsRoot ?? "/",
            JSON.parse(raw) as IslandResource,
          )
          setup.preloader.preload(resource, "navigation")
        })
        .catch(report)
    }
    for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[rel="next"]')) {
      if (anchor.href !== next.href) continue
      for (const event of ["pointerenter", "focusin", "touchstart"])
        anchor.addEventListener(event, warm, { signal, passive: true })
      if (anchor === document.activeElement) warm()
    }
  }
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
  if (document.querySelector("[data-docs-island]")) {
    const [module, custom] = await Promise.all([
      import("./components.tsx"),
      hasIslandSnapshots ? themeClient : undefined,
    ])
    if (signal.aborted) return
    module.mount(signal, document, context, scheduling, custom?.islandLoaders)
  }
  if (document.querySelector('[data-docs-widget="legacy-page"]')) {
    const legacy = await import("./legacy-page.tsx")
    if (signal.aborted) return
    legacy.mount(signal)
  }
  if (document.querySelector('[data-docs-widget="api-request"]')) {
    const module = await import("./api-request-panel.tsx")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("[data-docs-image-zoom]")) {
    const module = await import("./image-zoom.ts")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("pre[data-docs-twoslash] [data-docs-type]")) {
    const module = await import("./twoslash.ts")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("[data-docs-ask-ai]")) {
    const module = await import("./ask-ai.ts")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("[data-docs-banner-dismiss]")) {
    const module = await import("./banner.ts")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("[data-docs-copy-page]")) {
    const module = await import("./page-copy.tsx")
    if (signal.aborted) return
    module.mount(signal, themePluginClients.length ? () => reportCopy("markdown") : undefined)
  }
  if (document.querySelector(".prose pre")) {
    const module = await import("./copy.tsx")
    if (signal.aborted) return
    module.mount(
      signal,
      undefined,
      themePluginClients.length ? () => reportCopy("code") : undefined,
    )
  }
  const diagrams = document.querySelector<HTMLScriptElement>("script[data-docs-mermaid]")
  if (diagrams && document.querySelector(".prose pre > code.language-mermaid")) {
    const module = await import("./diagrams.ts")
    if (!signal.aborted) module.mount(diagrams, signal)
  }
  await Promise.all(enhancements)
}

function report(error: unknown) {
  if (document.visibilityState === "visible")
    console.error("Could not enhance the documentation page.", error)
}

async function start() {
  if (document.querySelector("[data-docs-example]")) void loadExamples().catch(() => {})
  const searchModule = container && import("./search.tsx")
  if (searchModule) void searchModule.catch(() => {})
  const dimensions = loadDimensions().catch(report)
  if (
    document.querySelector("[data-docs-soft-navigation], details.nav-mobile, details.nav-folder")
  ) {
    navigation = await import("./navigation.tsx")
    await dimensions
    navigation.mount()
  } else await dimensions
  const navigate = mountRoutes({
    beforeChange(refresh) {
      lifecycle?.abort()
      // A `docs dev` update keeps the menus and search the reader has open.
      if (refresh) return
      navigation?.closeNavigation()
      search?.close()
    },
    afterChange(searchChanged, refresh) {
      if (refresh) search?.reset()
      if (searchChanged) search?.update()
      navigation?.enhanceFolders()
      navigation?.revealCurrent()
      return mountPage(false, refresh).catch(report)
    },
  })
  if (agentMode) registerPlayground = (await import("./agent.ts")).connect(navigate)
  await Promise.all([
    mountPage(true),
    container &&
      searchModule &&
      searchModule.then(async ({ mountSearch }) => {
        search = await mountSearch(
          container,
          navigate,
          agentMode || document.documentElement.dataset.docsPreset !== "default",
        )
        container.hidden = false
      }),
  ])
}

syncAppearance()
if (CSS.supports("color", "light-dark(white, black)")) {
  for (const host of document.querySelectorAll<HTMLElement>("[data-docs-appearance]")) {
    const control = host.matches(".rail-appearance, .footer-appearance")
      ? import("./appearance.tsx")
      : import("./appearance-select.tsx")
    void control.then((module) => module.mount(host)).catch(report)
  }
}
void start().catch(report)
