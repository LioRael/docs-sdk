import { createElement } from "react"
import { createRoot } from "react-dom/client"
import { SearchDialog } from "@docs-sdk-dev/react/client"
import { DimensionSelect } from "@docs-sdk-dev/react/dimension-picker"
import { scoped, watchPackageManager, withPageContext } from "./package-manager.ts"

export function mountSearch(
  search: HTMLElement,
  signal: AbortSignal,
  navigate: (href: string) => void,
) {
  if (signal.aborted) return
  const index = search?.dataset.docsSearchIndex
  if (search && index) {
    const host = search
    const fallback = Array.from(host.childNodes)
    const root = createRoot(host)
    root.render(
      createElement(SearchDialog, {
        initialOpen: true,
        label: host.dataset.docsSearchLabel,
        locale: document.documentElement.lang,
        search: async (text, querySignal) => {
          const { search } = await import("./search-index.ts")
          const context = JSON.parse(host.dataset.docsContext ?? "{}") as Record<string, string>
          const selected = scoped?.current()?.state.effective ?? context
          return search(
            text,
            selected,
            index,
            { acceptRoute: scoped?.searchFilter(selected) },
            querySignal,
            host.dataset.docsLocaleDimension,
          )
        },
        navigate: (href) => navigate(withPageContext(href)),
      }),
    )
    signal.addEventListener(
      "abort",
      () => {
        root.unmount()
        host.replaceChildren(...fallback)
      },
      { once: true },
    )
  }
}

export function mountDimensions(signal: AbortSignal) {
  if (signal.aborted) return
  const context = scoped
  if (context)
    for (const host of document.querySelectorAll<HTMLElement>("[data-docs-react-dimension]")) {
      const name = host.dataset.docsReactDimension!
      const label = host.getAttribute("aria-label") ?? name
      const root = createRoot(host)
      const update = () => {
        const choices = context.choices(name)
        host.hidden =
          choices.length === 0 ||
          (host.hasAttribute("data-docs-hide-single") &&
            choices.filter((choice) => choice.available).length < 2)
        root.render(
          !host.hidden
            ? createElement(DimensionSelect, {
                label,
                sidebarDimension: host.closest("[data-docs-islands-site] .docs-navigation-filters")
                  ? name
                  : undefined,
                choices,
                select: (value, source) =>
                  context.choose(
                    name,
                    value,
                    source === "mouse" || source === "touch" || source === "pen",
                  ),
              })
            : null,
        )
      }
      update()
      watchPackageManager(update, signal)
      signal.addEventListener("abort", () => root.unmount(), { once: true })
    }
}
