import { loadDimensions, scoped } from "./package-manager.ts"
import { loadThemeClient, themeClientOnReading } from "virtual:docs-theme-client"
import loadNativeClient from "virtual:docs-native-client"
import { mountRoutes } from "./routes.ts"
import { syncAppearance } from "./preference.ts"
import type { IslandScheduling } from "./island-plan.ts"
import type { IslandResource } from "@docs-sdk-dev/web/islands"
import { mountSearch } from "./search.tsx"

const agentMode =
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  new URLSearchParams(location.search).get("agent") === "1"
const container = document.querySelector<HTMLElement>("[data-docs-search]")
let navigation: typeof import("./navigation.tsx") | undefined
let search: Awaited<ReturnType<typeof mountSearch>> | undefined
let registerPlayground: ReturnType<typeof import("./agent.ts").connect> | undefined
let lifecycle: AbortController | undefined

async function mountPage(initial = false) {
  const controller = new AbortController()
  lifecycle = controller
  const { signal } = controller
  if (document.querySelector("[data-docs-header-menu]")) {
    const { mountHeaderMenus } = await import("./header-menu.tsx")
    mountHeaderMenus(signal)
  }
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
  if (document.querySelector("details[data-slot=edition-list]")) {
    navigation ??= await import("./navigation.tsx")
    if (signal.aborted) return
    navigation.enhanceEditions(signal)
  }
  if (document.querySelector("[data-docs-toc]")) {
    const module = await import("./outline.ts")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("[data-fumadocs-toc]")) {
    void import("./fumadocs-toc.ts")
      .then((module) => {
        if (!signal.aborted) module.mount(signal)
      })
      .catch(report)
  }
  if (document.querySelector("[data-docs-accordions]")) {
    const module = await import("./accordions.tsx")
    if (signal.aborted) return
    module.mount(signal)
  }
  if (document.querySelector("ul[data-docs-tabs],[data-docs-bound-case]")) {
    const module = await import("./tabs.tsx")
    if (signal.aborted) return
    module.mount(signal, context)
  }
  const setupScheduling = async () => {
    const [plan, { createIslandPreloader }] = await Promise.all([
      import("./island-plan.ts"),
      import("@docs-sdk-dev/web/islands"),
    ])
    if (!signal.aborted) return { plan, preloader: createIslandPreloader(document, { signal }) }
  }
  let scheduling: IslandScheduling | undefined
  let schedulingSetup: ReturnType<typeof setupScheduling> | undefined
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
    }
  }
  if (document.head.querySelector("[data-docs-island-resources]")) {
    schedulingSetup ??= setupScheduling()
    const setup = await schedulingSetup
    if (!setup || signal.aborted) return
    const resources = setup.plan.readIslandResources(document)
    if (resources) scheduling = { resources, preloader: setup.preloader }
  }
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
  if (document.querySelector("[data-docs-example]")) {
    const module = await import("./examples.tsx")
    if (signal.aborted) return
    module.mount(signal, registerPlayground, context, document, scheduling)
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
    module.mount(signal)
  }
  if (document.querySelector(".prose pre")) {
    const module = await import("./copy.tsx")
    if (signal.aborted) return
    module.mount(signal)
  }
  const diagrams = document.querySelector<HTMLScriptElement>("script[data-docs-mermaid]")
  if (diagrams && document.querySelector(".prose pre > code.language-mermaid")) {
    const module = await import("./diagrams.ts")
    if (!signal.aborted) module.mount(diagrams, signal)
  }
}

function report(error: unknown) {
  if (document.visibilityState === "visible")
    console.error("Could not enhance the documentation page.", error)
}

async function start() {
  await loadDimensions().catch(report)
  if (
    document.querySelector("[data-docs-soft-navigation], details.nav-mobile, details.nav-folder")
  ) {
    navigation = await import("./navigation.tsx")
    navigation.mount()
  }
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
      return mountPage().catch(report)
    },
  })
  if (agentMode) registerPlayground = (await import("./agent.ts")).connect(navigate)
  if (container) {
    search = await mountSearch(
      container,
      navigate,
      agentMode || document.documentElement.dataset.docsPreset !== "default",
    )
    container.hidden = false
  }
  await mountPage(true)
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
