import { createSignal, untrack } from "solid-js"
import { render } from "@solidjs/web"
import { englishEditionText } from "@docs-sdk-dev/core"
import { SelectEntry } from "./select-entry.tsx"
import { DimensionLabel } from "./dimension-label.tsx"
import { scoped, watchPackageManager } from "./package-manager.ts"
import { createSelectWidthTransition } from "./select-width.ts"
import { retainHeaderMenu } from "./navigation-tree.ts"

const retained = new Map<HTMLDetailsElement, { controller: AbortController; refresh(): void }>()

export async function mountHeaderMenus(signal: AbortSignal) {
  const Dimension = document.querySelector("details[data-docs-edition-picker]")
    ? (await import("@docs-sdk-dev/solid/dimension-picker")).Dimension
    : undefined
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
        options: Array.from(
          fallback.querySelectorAll<HTMLElement>("a[href], [data-docs-disabled-choice]"),
          (option) => {
            const href = option.getAttribute("href") ?? undefined
            return {
              link: option,
              href,
              lang: option.lang || undefined,
              current: option.hasAttribute("aria-current"),
              value: option.dataset.docsChoice ?? option.dataset.docsDisabledChoice ?? href ?? "",
              title: option.querySelector("strong")?.textContent,
              description: option.querySelector("small")?.textContent,
              text: option.textContent.trim(),
            }
          },
        ),
      }
    }
    const initial = read()
    if (!initial.label || !initial.title) continue
    const [menu, setMenu] = createSignal(initial)

    const dimension = fallback.dataset.docsReadingChoice
    const editionDimension = fallback.hasAttribute("data-docs-edition-picker")
      ? dimension
      : undefined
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
      }
    }
    const focused = fallback.contains(document.activeElement)
    const container = document.createElement("div")
    fallback.after(container)
    const product = fallback.hasAttribute("data-docs-products-fallback")
    const labeled =
      dimension &&
      !product &&
      (inDrawer || fallback.closest(".docs-header-dimensions")) &&
      document.documentElement.hasAttribute("data-docs-islands-site")
    const popup = {
      sideOffset: product || !labeled ? 6 : 4,
      class: `docs-header-menu-panel docs-control-menu${product ? " docs-control-menu--product" : labeled ? " docs-control-menu--dimension" : ""}`,
    }
    const pick = (choice: (typeof initial.options)[number] | undefined) => {
      if (!choice?.href) return
      if (dimension && choice.link.dataset.docsChoice)
        scoped?.remember(dimension, choice.value, choice.href)
      choice.link.click()
    }
    const dispose = render(
      () =>
        editionDimension && Dimension ? (
          <Dimension.Picker
            label={menu().label}
            leading={
              labeled ? (
                <DimensionLabel
                  label={menu().label}
                  locale={editionDimension === scoped?.localeKey || editionDimension === "locale"}
                />
              ) : undefined
            }
            defaultOpen={fallback.open}
            popup={{ ...popup, alignItemWithTrigger: false }}
            dimension={{
              dimension: editionDimension,
              choices: menu().options.map(({ value, href, current }) => ({
                value,
                route: href,
                current,
              })),
            }}
            text={{
              ...englishEditionText,
              unavailable: (value) => value,
              value: (_, value) =>
                menu().options.find((option) => option.value === value)?.text ?? value,
            }}
            navigate={(href) => pick(menu().options.find((option) => option.href === href))}
          />
        ) : (
          <SelectEntry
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
            displayValue={
              product
                ? menu().title
                : !dimension
                  ? (menu().options.find((option) => option.current)?.text ?? menu().title)
                  : undefined
            }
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
            popup={popup}
            onValueChange={(value) => pick(menu().options.find((option) => option.value === value))}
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
    if (focused) container.querySelector<HTMLElement>('[data-slot="select-trigger"]')?.focus()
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
