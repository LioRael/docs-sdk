import { placeSiteAppearance } from "./appearance-placement.ts"
import { mountCompactAppearanceEntry } from "./appearance-trigger.ts"
import { mountChrome } from "./mount-chrome.ts"
import { watchDrawer } from "./drawer-events.ts"
import { loadDimensions } from "./package-manager.ts"
import { appearanceValues } from "@docs-sdk-dev/web/appearance"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import { preference, syncAppearance } from "./preference.ts"
import { loadThemeClient, themePluginClients } from "virtual:docs-theme-client"
import { mountRoutes } from "./routes.ts"
import { mountNavigationHoverEntry } from "./navigation-hover-entry.ts"
import { documentMotion } from "virtual:docs-client-features"

let lifetime = new AbortController()
window.addEventListener("pagehide", ({ persisted }) => {
  if (!persisted) lifetime.abort()
})

function report(error: unknown) {
  console.error("Could not enhance the documentation page.", error)
}

async function start() {
  mountNavigationHoverEntry(report)
  const control = document.querySelector<HTMLElement>("[data-docs-appearance-control]")
  const appearanceHost = control?.closest<HTMLElement>("[data-docs-appearance-select]")
  if (control && appearanceHost && CSS.supports("color", "light-dark(white,black)")) {
    placeSiteAppearance()
    window.addEventListener("resize", () => placeSiteAppearance(), { passive: true })
    mountCompactAppearanceEntry(control, report, () => import("./react-appearance.ts"))
    appearanceHost.hidden = false
  }
  await loadDimensions(() => import("./scoped-context.ts")).catch(report)
  const routes = mountRoutes({
    beforeChange(refresh) {
      if (!refresh) document.querySelector("details.nav-mobile[open]")?.removeAttribute("open")
      lifetime.abort()
      lifetime = new AbortController()
    },
    afterChange: () => mountPage().catch(report),
  })
  async function mountPage() {
    const { signal } = lifetime
    const menu = document.querySelector<HTMLDetailsElement>("details.nav-mobile")
    const trigger = menu?.querySelector("summary")
    if (menu && trigger) {
      const sync = () => trigger.setAttribute("aria-expanded", String(menu.open))
      sync()
      menu.addEventListener("toggle", sync, { signal })
      signal.addEventListener(
        "abort",
        watchDrawer(
          menu,
          () => trigger,
          () => menu.open,
          (value) => {
            menu.open = value
          },
        ),
        { once: true },
      )
    }
    const session = document.querySelector("[data-docs-context-bridge]")
      ? await import("./context-bridge.ts").then(({ createPageBridge }) => createPageBridge(signal))
      : undefined
    if (signal.aborted) return
    session?.activate()
    const jobs = []
    if (
      documentMotion &&
      document.querySelector(
        "main[data-docs-motion]:has([data-docs-package-install], [data-docs-example])",
      )
    )
      jobs.push(documentMotion().then(({ mountInstallMotion }) => mountInstallMotion(signal)))
    if (loadThemeClient)
      jobs.push(
        loadThemeClient().then((theme) => {
          if (!signal.aborted) theme.mountTheme?.(document, signal)
        }),
      )
    for (const [id, load] of themePluginClients ?? [])
      if (document.querySelector(`[data-docs-plugin="${CSS.escape(id)}"]`))
        jobs.push(
          load().then((plugin) => {
            if (!signal.aborted) plugin.mountTheme?.(document, signal)
          }),
        )
    if (document.querySelector("[data-docs-accordions]"))
      jobs.push(
        import("./react-accordion.ts").then(({ mountAccordions }) => mountAccordions(signal)),
      )
    // Attach Copy before React moves the code frames out of the static list.
    // Both chunks can load in parallel, but the panels may be detached until commit.
    const copy = document.querySelector("[data-docs-copy-page], [data-docs-share-page], .prose pre")
      ? import("./react-copy.ts").then(({ mountCopy }) => mountCopy(signal)).catch(report)
      : undefined
    if (copy) jobs.push(copy)
    if (document.querySelector("ul[data-docs-tabs], [data-docs-bound-case]"))
      jobs.push(
        Promise.all([import("./react-tabs.ts"), copy]).then(([{ mountTabs }]) =>
          mountTabs(signal, session?.bridge),
        ),
      )
    if (document.querySelector("[data-docs-image-zoom]"))
      jobs.push(import("./image-zoom.ts").then(({ mount }) => mount(signal)))
    if (document.querySelector("[data-docs-ask-ai]"))
      jobs.push(import("./ask-ai.ts").then(({ mount }) => mount(signal)))
    if (document.querySelector("[data-docs-banner-dismiss]"))
      jobs.push(import("./banner.ts").then(({ mount }) => mount(signal)))
    if (document.querySelector("pre[data-docs-twoslash] [data-docs-type]"))
      jobs.push(import("./twoslash.ts").then(({ mount }) => mount(signal)))

    mountChrome(signal, (module, mount) =>
      jobs.push(
        module
          .then((loaded) => {
            if (!signal.aborted) mount(loaded)
          })
          .catch(report),
      ),
    )
    const searches = [...document.querySelectorAll<HTMLElement>("[data-docs-react-search]")]
    const search = searches[0]
    if (search) {
      let loading = false
      let outlet: HTMLElement | undefined
      const open = (host: HTMLElement) => {
        if (signal.aborted) return
        if (menu?.open) {
          menu.open = false
          trigger?.focus()
        }
        if (loading) {
          outlet?.querySelector("button")?.click()
          return
        }
        if (searches.length > 1 || menu?.contains(host)) {
          const target = host.cloneNode(false) as HTMLElement
          target.removeAttribute("data-docs-react-search")
          target.removeAttribute("data-docs-search")
          target.dataset.docsSearchDelegated = ""
          document.body.append(target)
          signal.addEventListener("abort", () => target.remove(), { once: true })
          outlet = target
        }
        loading = true
        const styles = document.querySelector<HTMLLinkElement>("link[data-docs-search-style]")
        if (styles && !styles.rel) styles.rel = "stylesheet"
        void import("./react-controls.ts")
          .then(({ mountSearch }) => mountSearch(outlet ?? host, signal, routes.navigate))
          .catch((error: unknown) => {
            loading = false
            report(error)
          })
      }
      for (const host of searches)
        host.querySelector("button")?.addEventListener("click", () => open(host), { signal })
      document.addEventListener(
        "keydown",
        (event) => {
          if (
            loading ||
            event.defaultPrevented ||
            event.altKey ||
            event.shiftKey ||
            !(event.metaKey || event.ctrlKey) ||
            event.key.toLowerCase() !== searchShortcut.split("+")[1]
          )
            return
          event.preventDefault()
          open(searches.find((host) => host.getClientRects().length) ?? search)
        },
        { signal },
      )
    }
    const appearance = document.querySelector<HTMLElement>("[data-docs-react-appearance]")
    if (appearance) {
      const buttons = [...appearance.querySelectorAll("button")]
      const update = () =>
        buttons.forEach((button, index) => {
          const selected = appearanceValues[index] === preference.get().value
          button.setAttribute("aria-pressed", String(selected))
          button.toggleAttribute("data-pressed", selected)
        })
      for (const [index, value] of appearanceValues.entries())
        buttons[index]?.addEventListener("click", () => preference.select(value), { signal })
      update()
      signal.addEventListener("abort", preference.subscribe(update), { once: true })
    }
    if (
      document.querySelector(
        "[data-docs-react-dimension],[data-docs-visible-when],details[data-docs-header-menu]",
      )
    )
      jobs.push(
        import("./react-controls.ts").then(({ mountDimensions }) => mountDimensions(signal)),
      )
    if (document.querySelector("[data-docs-example]"))
      jobs.push(
        Promise.all([import("./react-examples.ts"), loadThemeClient?.()]).then(([module, theme]) =>
          module.mountExamples(signal, session?.bridge, theme?.previewSlots),
        ),
      )
    if (document.querySelector("[data-docs-island]"))
      jobs.push(
        import("./react-islands.ts").then(({ mountIslands }) =>
          mountIslands(signal, session?.bridge),
        ),
      )
    if (
      document.querySelector('[data-docs-widget="api-request"], [data-docs-widget="external-page"]')
    )
      jobs.push(import("./react-widgets.ts").then(({ mountWidgets }) => mountWidgets(signal)))
    const diagram = document.querySelector<HTMLMetaElement>("meta[data-docs-mermaid]")
    if (diagram)
      jobs.push(import("./diagrams.ts").then(({ mount }) => mount(diagram.content, signal)))
    const native = document.querySelector<HTMLElement>("[data-docs-react-native]")
    const nativeEntry = document.head.querySelector<HTMLLinkElement>(
      "link[data-docs-native-client]",
    )
    if (native && nativeEntry) {
      const source = nativeEntry.href
      const load = import(/* @vite-ignore */ source) as Promise<
        typeof import("./react-native-client.ts")
      >
      jobs.push(load.then(({ mount }) => mount(native, signal)))
    }
    await Promise.all(jobs.map((job) => job.catch(report)))
  }

  if (!(await routes.syncContext())) await mountPage()
}

syncAppearance()
void start().catch(report)
