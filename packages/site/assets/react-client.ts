import { loadDimensions } from "./package-manager.ts"
import { appearanceValues } from "@docs-sdk-dev/web/appearance"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import { preference, syncAppearance } from "./preference.ts"
import { loadThemeClient, themePluginClients } from "virtual:docs-theme-client"
import { mountRoutes } from "./routes.ts"
import { mountNavigationHoverEntry } from "./navigation-hover-entry.ts"
import { documentMotion, examples } from "virtual:docs-client-features"

let lifetime = new AbortController()
window.addEventListener("pagehide", ({ persisted }) => {
  if (!persisted) lifetime.abort()
})

function report(error: unknown) {
  console.error("Could not enhance the documentation page.", error)
}

async function start() {
  mountNavigationHoverEntry(report)
  await loadDimensions(() => import("./scoped-context.ts")).catch(report)
  const routes = mountRoutes({
    beforeChange() {
      lifetime.abort()
      lifetime = new AbortController()
    },
    afterChange: () => mountPage().catch(report),
  })
  async function mountPage() {
    const { signal } = lifetime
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
    if (document.querySelector("ul[data-docs-tabs], [data-docs-bound-case]"))
      jobs.push(
        import("./react-tabs.ts").then(({ mountTabs }) => mountTabs(signal, session?.bridge)),
      )
    if (document.querySelector("[data-docs-copy-page], .prose pre"))
      jobs.push(import("./react-copy.ts").then(({ mountCopy }) => mountCopy(signal)))
    if (document.querySelector("[data-docs-image-zoom]"))
      jobs.push(import("./image-zoom.ts").then(({ mount }) => mount(signal)))
    if (document.querySelector("[data-docs-ask-ai]"))
      jobs.push(import("./ask-ai.ts").then(({ mount }) => mount(signal)))
    if (document.querySelector("[data-docs-banner-dismiss]"))
      jobs.push(import("./banner.ts").then(({ mount }) => mount(signal)))
    if (document.querySelector("pre[data-docs-twoslash] [data-docs-type]"))
      jobs.push(import("./twoslash.ts").then(({ mount }) => mount(signal)))

    if (document.querySelector("[data-docs-toc]"))
      jobs.push(import("./outline.ts").then(({ mount }) => mount(signal)))
    const search = document.querySelector<HTMLElement>("[data-docs-react-search]")
    if (search) {
      let loading = false
      const open = () => {
        if (loading || signal.aborted) return
        loading = true
        const styles = document.querySelector<HTMLLinkElement>("link[data-docs-search-style]")
        if (styles && !styles.rel) styles.rel = "stylesheet"
        void import("./react-controls.ts")
          .then(({ mountSearch }) => mountSearch(search, signal, routes.navigate))
          .catch((error: unknown) => {
            loading = false
            report(error)
          })
      }
      const trigger = search.querySelector("button")
      trigger?.addEventListener("click", open, { signal })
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
          open()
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
    if (document.querySelector("[data-docs-react-dimension]"))
      jobs.push(
        import("./react-controls.ts").then(({ mountDimensions }) => mountDimensions(signal)),
      )
    if (document.querySelector("[data-docs-example]"))
      jobs.push(
        examples
          ? Promise.all([examples(), loadThemeClient?.()]).then(([module, theme]) => {
              if (!signal.aborted)
                module.mount(
                  signal,
                  undefined,
                  session?.bridge,
                  document,
                  undefined,
                  theme?.previewSlots,
                )
            })
          : import("./react-examples.ts").then(({ mountExamples }) =>
              mountExamples(signal, session?.bridge),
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
