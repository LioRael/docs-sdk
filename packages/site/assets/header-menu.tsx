import { createSignal, untrack } from "solid-js"
import { render } from "@solidjs/web"
import { Select } from "./control-select.ts"
import { DimensionLabel } from "./dimension-label.tsx"
import { scoped, watchPackageManager } from "./package-manager.ts"
import { createSelectWidthTransition } from "./select-width.ts"
import { retainHeaderMenu } from "./navigation-tree.ts"

const retained = new Map<HTMLDetailsElement, { controller: AbortController; refresh(): void }>()

export function mountHeaderMenus(signal: AbortSignal) {
  if (signal.aborted) return
  for (const [fallback, { controller }] of retained) {
    if (fallback.isConnected) continue
    controller.abort()
    retained.delete(fallback)
  }
  for (const fallback of document.querySelectorAll<HTMLDetailsElement>(
    "details[data-docs-header-menu]",
  )) {
    const existing = retained.get(fallback)
    if (existing) {
      existing.refresh()
      continue
    }
    const read = () => {
      const summary = fallback.querySelector("summary")
      return {
        label: summary?.getAttribute("aria-label") ?? "",
        title: summary?.textContent.trim() ?? "",
        prefix: summary?.dataset.docsProductPrefix,
        options: Array.from(fallback.querySelectorAll<HTMLAnchorElement>("a[href]"), (link) => ({
          link,
          href: link.getAttribute("href")!,
          lang: link.getAttribute("lang") ?? undefined,
          hreflang: link.getAttribute("hreflang") ?? undefined,
          current: link.hasAttribute("aria-current"),
          value: link.dataset.docsChoice ?? link.getAttribute("href")!,
          title: link.querySelector("strong")?.textContent,
          description: link.querySelector("small")?.textContent,
          text: link.textContent.trim(),
        })),
      }
    }
    const initial = read()
    if (!initial.label || !initial.title) continue
    const [menu, setMenu] = createSignal(initial)

    const dimension = fallback.dataset.docsReadingChoice
    const inDrawer = fallback.dataset.docsHeaderMenu === "drawer"
    const controller =
      fallback.closest("[data-docs-nav]") && !fallback.closest("main")
        ? new AbortController()
        : undefined
    const lifetime = controller?.signal ?? signal
    const context = scoped
    let updateBrand: (() => void) | undefined
    if (dimension === "product" && !inDrawer && context) {
      const header = fallback.closest("header")
      const brands = Array.from(
        header?.querySelectorAll<HTMLAnchorElement>(
          "[data-docs-resume-product], [data-docs-mobile-resume-product]",
        ) ?? [],
        (link) => [link, link.getAttribute("href")!] as const,
      )
      if (brands.length) {
        updateBrand = () => {
          const { options } = untrack(menu)
          const preferred = context.current()?.state.persisted
          const product = options.find(({ value }) => value === preferred?.product)
          const locale = preferred?.[context.localeKey]
          for (const [brand, initial] of brands) {
            const href = product && product !== options[0] ? product.href : initial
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
      }
    }
    const focused = fallback.contains(document.activeElement)
    const container = document.createElement("div")
    fallback.after(container)
    const product = dimension === "product"
    const labeled =
      !product &&
      (inDrawer || fallback.closest(".docs-header-dimensions")) &&
      document.documentElement.hasAttribute("data-docs-islands-site")
    const dispose = render(
      () => (
        <Select
          label={menu().label}
          value={menu().options.find((option) => option.current)?.value}
          items={menu().options.map((option) => ({
            value: option.value,
            label: option.title ?? option.text,
            lang: option.lang,
            description: option.description,
          }))}
          defaultOpen={fallback.open}
          triggerClass="docs-header-menu-trigger"
          displayValue={product ? menu().title : undefined}
          triggerData={menu().prefix ? { "data-docs-product-prefix": menu().prefix! } : undefined}
          leading={labeled ? <DimensionLabel label={menu().label} locale /> : undefined}
          renderOption={
            product
              ? (option) => (
                  <>
                    <strong>{option.label}</strong>
                    {option.description && <small>{option.description}</small>}
                  </>
                )
              : undefined
          }
          popup={{
            sideOffset: product || !labeled ? 6 : 4,
            class: `docs-header-menu-panel docs-control-menu${product ? " docs-control-menu--product" : labeled ? " docs-control-menu--dimension" : ""}`,
          }}
          onValueChange={(value) => {
            const choice = menu().options.find((option) => option.value === value)
            if (!choice) return
            if (dimension && choice.link.dataset.docsChoice)
              scoped?.remember(dimension, choice.value, choice.href)
            choice.link.click()
          }}
        />
      ),
      container,
    )
    fallback.hidden = true
    if (controller) {
      const width = product && !inDrawer ? createSelectWidthTransition() : undefined
      controller.signal.addEventListener("abort", () => width?.dispose(), { once: true })
      retainHeaderMenu(fallback, container)
      retained.set(fallback, {
        controller,
        refresh() {
          const next = read()
          const trigger = container.querySelector<HTMLElement>(".docs-header-menu-trigger")
          if (width && trigger && untrack(menu).title !== next.title)
            width.change([trigger], () => setMenu(next))
          else setMenu(next)
          updateBrand?.()
        },
      })
    }
    if (focused) container.querySelector<HTMLElement>(".docs-header-menu-trigger")?.focus()
    lifetime.addEventListener(
      "abort",
      () => {
        dispose()
        container.remove()
        fallback.hidden = false
        fallback.open = false
      },
      { once: true },
    )
  }
}
