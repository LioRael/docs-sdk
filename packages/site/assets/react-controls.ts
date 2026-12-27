import { referenceSearch } from "./reference-search.ts"
import { watchBrand, watchVisibility } from "./dimension-visibility.ts"
import { createElement } from "react"
import { createRoot } from "react-dom/client"
import { SearchDialog, SegmentedControl } from "@docs-sdk-dev/react/client"
import { DimensionSelect } from "@docs-sdk-dev/react/dimension-picker"
import { createDimensionSelectModel } from "@docs-sdk-dev/web/dimension"
import { scoped, watchPackageManager, withPageContext } from "./package-manager.ts"

export function mountSearch(
  search: HTMLElement,
  signal: AbortSignal,
  navigate: (href: string) => void,
) {
  if (signal.aborted) return
  const index = search?.dataset.docsSearchIndex
  if (search && index) {
    const catalog = referenceSearch()
    const host = search
    const fallback = Array.from(host.childNodes)
    const root = createRoot(host)
    const scope = document.querySelector<HTMLElement>("main[data-docs-search-product]")?.dataset
    root.render(
      createElement(SearchDialog, {
        initialOpen: true,
        label: catalog?.label ?? host.dataset.docsSearchLabel,
        placeholder: catalog?.placeholder,
        searchOnEmpty: !!catalog,
        locale: document.documentElement.lang,
        product: scope?.docsSearchProduct
          ? {
              id: scope.docsSearchProduct,
              title: scope.docsSearchProductTitle ?? scope.docsSearchProduct,
            }
          : undefined,
        search: async (text, querySignal, options) => {
          if (catalog) return catalog.search(text, querySignal)
          const { search } = await import("./search-index.ts")
          const context = JSON.parse(host.dataset.docsContext ?? "{}") as Record<string, string>
          const selected = scoped?.current()?.state.effective ?? context
          return search(
            text,
            selected,
            index,
            { product: options?.product, acceptRoute: scoped?.searchFilter(selected) },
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
  for (const fallback of document.querySelectorAll<HTMLDetailsElement>(
    "details[data-docs-header-menu]",
  )) {
    const label = fallback.querySelector("summary")?.getAttribute("aria-label")
    if (!label) continue
    const options = [
      ...fallback.querySelectorAll<HTMLElement>("a[href], [data-docs-disabled-choice]"),
    ]
    const choices = options.map((option, i) => ({
      value: String(i),
      label: option.querySelector("strong")?.textContent ?? option.textContent.trim(),
      current: option.hasAttribute("aria-current"),
      available: option.hasAttribute("href"),
    }))
    const host = document.createElement("div")
    if (fallback.classList.contains("docs-header-menu")) host.className = "docs-header-menu"
    fallback.after(host)
    const root = createRoot(host)
    const dimension = fallback.dataset.docsReadingChoice
    if (context)
      watchBrand(
        fallback,
        context,
        () =>
          options.map((option) => ({
            value: option.dataset.docsChoice ?? "",
            href: option.getAttribute("href") ?? undefined,
          })),
        signal,
      )
    root.render(
      createElement(DimensionSelect, {
        label,
        choices,
        defaultOpen: fallback.open,
        placeholder: fallback.querySelector("summary")?.textContent.trim(),
        triggerClassName: "docs-header-menu-trigger",
        popupClassName:
          "docs-header-menu-panel docs-control-menu" +
          (fallback.hasAttribute("data-docs-products-fallback")
            ? " docs-control-menu--product"
            : ""),
        sidebarDimension: fallback.hasAttribute("data-docs-edition-picker") ? dimension : undefined,
        select(value) {
          const option = options[Number(value)]
          if (!option?.hasAttribute("href")) return
          if (
            dimension &&
            context &&
            fallback.hasAttribute("data-docs-edition-picker") &&
            option.dataset.docsChoice &&
            option.dataset.via !== "entry"
          ) {
            context.choose(dimension, option.dataset.docsChoice)
          } else {
            if (dimension && option.dataset.docsChoice)
              context?.remember(dimension, option.dataset.docsChoice, option.getAttribute("href")!)
            option.click()
          }
        },
      }),
    )
    fallback.hidden = true
    signal.addEventListener(
      "abort",
      () => {
        root.unmount()
        host.remove()
        fallback.hidden = false
      },
      { once: true },
    )
  }
  if (context) watchVisibility(context, signal)
  if (context)
    for (const host of document.querySelectorAll<HTMLElement>("[data-docs-react-dimension]")) {
      const name = host.dataset.docsReactDimension!
      const label = host.getAttribute("aria-label") ?? name
      const root = createRoot(host)
      const presentation = host.closest<HTMLElement>("[data-presentation]")?.dataset.presentation
      const update = () => {
        const choices = context.choices(name)
        host.hidden =
          choices.length === 0 ||
          (host.hasAttribute("data-docs-hide-single") &&
            choices.filter((choice) => choice.available).length < 2)
        if (!host.hidden && presentation && presentation !== "picker") {
          const model = createDimensionSelectModel(choices)
          root.render(
            createElement(
              SegmentedControl.Root<string>,
              {
                orientation: presentation === "list" ? "vertical" : "horizontal",
                "aria-label": label,
                value: model.value,
                onValueChange: (value) => model.select(value, (next) => context.choose(name, next)),
              },
              model.items.map((item) =>
                createElement(
                  SegmentedControl.Item,
                  { key: item.value, value: item.value, disabled: item.disabled },
                  item.label,
                ),
              ),
            ),
          )
          return
        }
        root.render(
          !host.hidden
            ? createElement(DimensionSelect, {
                label,
                sidebarDimension: host.closest(
                  "[data-docs-islands-site] :is(.docs-navigation-filters,.docs-composition,.docs-drawer-dimensions,.docs-header-dimensions)",
                )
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
