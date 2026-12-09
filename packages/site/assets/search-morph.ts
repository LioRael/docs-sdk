import { languageName } from "@docs-sdk-dev/core"
import type { SiteThemeChrome } from "@docs-sdk-dev/core/theme"
import type { ClientLabels } from "@docs-sdk-dev/web/client-labels"

export function mobileSearchOrigin(trigger: Element | null | undefined) {
  if (!matchMedia("(max-width: 760px) and (prefers-reduced-motion: no-preference)").matches) return

  const header = trigger?.closest(".bar")
  const bounds = header?.getBoundingClientRect()
  if (!header || !bounds?.height || bounds.bottom <= 0 || bounds.top >= innerHeight) return

  const gap = Number.parseFloat(getComputedStyle(header).getPropertyValue("--islands-gap")) || 0
  const artwork = document.createElement("div")
  artwork.className = "islands-search-origin-content"
  artwork.inert = true
  artwork.setAttribute("aria-hidden", "true")
  const brand = header.querySelector(".docs-product-brand") ?? header.querySelector(".brand")
  if (brand) artwork.append(brand.cloneNode(true))
  if (trigger) artwork.append(trigger.cloneNode(true))
  const menu = document.querySelector(".nav-mobile .docs-mobile-menu-trigger")
  if (menu) {
    const glyph = document.createElement("span")
    glyph.className = "islands-search-origin-menu"
    artwork.append(glyph)
  }
  for (const element of artwork.querySelectorAll("*")) {
    for (const name of element.getAttributeNames()) {
      if (name === "id" || name === "popover" || name.startsWith("data-docs-"))
        element.removeAttribute(name)
    }
  }

  return { height: bounds.height, offset: bounds.top - gap, artwork }
}

export function mobileSearchMorphStyle(origin: NonNullable<ReturnType<typeof mobileSearchOrigin>>) {
  return {
    "--islands-search-origin-height": `${origin.height}px`,
    "--islands-search-origin-offset": `${origin.offset}px`,
  }
}

export async function finishPendingSearchMotion(surface: HTMLElement) {
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  await Promise.allSettled(surface.getAnimations().map((animation) => animation.finished))
}

type FilterOption = { value: string; label: string }
export type SearchProductOption = FilterOption & { description?: string; sections?: FilterOption[] }

export function readSearchProducts(container: HTMLElement, allProducts: string) {
  const { docsSearchProducts, docsSearchProduct, docsSearchProductTitle } = container.dataset
  const products: SearchProductOption[] = docsSearchProducts
    ? (JSON.parse(docsSearchProducts) as SearchProductOption[])
    : docsSearchProduct
      ? [{ value: docsSearchProduct, label: docsSearchProductTitle ?? docsSearchProduct }]
      : []
  return products.length ? [{ value: "", label: allProducts }, ...products] : []
}

export const searchFilterEdges = ["start", "end"] as const
const searchFilterOrder = ["product", "section", "tags", "locale"] as const

export function readSearchFilterLayout(container: HTMLElement) {
  const placement: SiteThemeChrome["searchFilterPlacement"] = JSON.parse(
    container.dataset.docsSearchFilterPlacement ?? "{}",
  )
  const locale = container.dataset.docsLocaleDimension ?? "locale"
  return (edge: (typeof searchFilterEdges)[number]) =>
    searchFilterOrder.filter((filter) => {
      const key = filter === "locale" ? locale : filter
      return (placement?.[key] ?? (filter === "locale" ? "end" : "start")) === edge
    })
}

export function searchStartupFilters(container: HTMLElement, labels: ClientLabels) {
  const row = document.createElement("div")
  row.className = "search-filters"
  const { docsSearchProduct: product, docsLocaleDimension } = container.dataset
  const locales = JSON.parse(container.dataset.docsSearchLocales ?? "[]") as string[]
  const context = JSON.parse(container.dataset.docsContext ?? "{}") as Record<string, string>
  const products = readSearchProducts(container, labels.searchAllProducts)
  function filter(label: string, options: FilterOption[], selected: string) {
    const wrapper = document.createElement("label")
    wrapper.className = "islands-search-native-filter"
    const input = document.createElement("select")
    input.setAttribute("aria-label", label)
    const syncLabel = () => {
      wrapper.dataset.label = input.selectedOptions[0]?.text ?? ""
    }
    input.addEventListener("change", syncLabel)
    function update(options: FilterOption[], value: string) {
      input.replaceChildren(...options.map((item) => new Option(item.label, item.value)))
      input.value = value
      syncLabel()
    }
    update(options, selected)
    wrapper.append(input)
    return { input, update, wrapper }
  }

  const productFilter = product ? filter(labels.searchProductScope, products, product) : undefined
  const section = productFilter ? filter(labels.searchSection, [], "") : undefined
  if (section && productFilter) {
    const syncSections = () => {
      const options =
        products.find(({ value }) => value === productFilter.input.value)?.sections ?? []
      section.wrapper.hidden = options.length < 2
      section.update([{ value: "", label: labels.searchAllSections }, ...options], "")
    }
    syncSections()
    productFilter.input.addEventListener("change", syncSections)
  }
  const locale = context[docsLocaleDimension ?? "locale"] ?? document.documentElement.lang
  const language =
    locales.length > 1
      ? filter(
          labels.searchLanguage,
          locales.map((value) => ({ value, label: languageName(value) })),
          locale,
        )
      : undefined
  const filters = { product: productFilter, section, tags: undefined, locale: language }
  const layout = readSearchFilterLayout(container)
  for (const edge of searchFilterEdges) {
    const group = document.createElement("div")
    group.className = "islands-search-filter-group"
    group.dataset.region = edge
    for (const key of layout(edge)) {
      const wrapper = filters[key]?.wrapper
      if (wrapper) group.append(wrapper)
    }
    if (group.childElementCount) row.append(group)
  }
  return row.childElementCount
    ? {
        row,
        product: () => productFilter?.input.value,
        section: () => section?.input.value || undefined,
        locale: () => language?.input.value,
      }
    : undefined
}
