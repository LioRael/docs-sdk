import { watchPackageManager, type scoped } from "./package-manager.ts"

export function watchVisibility(context: NonNullable<typeof scoped>, signal: AbortSignal) {
  for (const item of document.querySelectorAll<HTMLElement>("[data-docs-visible-when]")) {
    const matches = Object.entries(
      JSON.parse(item.dataset.docsVisibleWhen!) as Record<string, string>,
    )
    const update = () => {
      const values = context.current()?.state.effective
      item.hidden = matches.some(([key, value]) => values?.[key] !== value)
    }
    update()
    watchPackageManager(update, signal)
  }
}

export function watchBrand(
  fallback: HTMLDetailsElement,
  context: NonNullable<typeof scoped>,
  optionsForMenu: () => readonly { value: string; href?: string }[],
  lifetime: AbortSignal,
) {
  const dimension = fallback.dataset.docsReadingChoice
  if (
    !dimension ||
    fallback.dataset.docsHeaderMenu === "drawer" ||
    !fallback.hasAttribute("data-docs-products-fallback")
  )
    return
  const header = fallback.closest("header")
  const brands = Array.from(
    header?.querySelectorAll<HTMLAnchorElement>(
      "[data-docs-resume-product], [data-docs-mobile-resume-product]",
    ) ?? [],
    (link) => [link, link.getAttribute("href")!] as const,
  )
  if (brands.length) {
    const updateBrand = () => {
      const options = optionsForMenu()
      const preferred = context.current()?.state.persisted
      const product = options.find(({ value }) => value === preferred?.[dimension])
      const locale = preferred?.[context.localeKey]
      for (const [brand, initial] of brands) {
        const href = product?.href && product !== options[0] ? product.href : initial
        brand.setAttribute("href", locale ? context.localize(href, locale) : href)
      }
    }
    updateBrand()
    watchPackageManager(updateBrand, lifetime)
    lifetime.addEventListener(
      "abort",
      () => {
        for (const [brand, initial] of brands) brand.setAttribute("href", initial)
      },
      { once: true },
    )
    return updateBrand
  }
}
