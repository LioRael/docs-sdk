import {
  contextChoice,
  observeBoundCase,
  type IslandContext,
} from "@docs-sdk-dev/web/context-bridge"
import { contentTabValue, createContentTabsModel } from "@docs-sdk-dev/web/choices"
import {
  mayReadPageContext,
  pageContext,
  selectChoice,
  supportedChoice,
  watchPackageManager,
} from "./package-manager.ts"

export function prepareTabs(list: HTMLUListElement, signal: AbortSignal, bridge?: IslandContext) {
  // Return the visible preview content to the list before either renderer reads it.
  const preview = list.parentElement
  const index = preview?.dataset.docsTabPreview
  if (preview && index !== undefined) {
    const body = preview.querySelector(':scope > [data-slot="tabs"] > [role="tabpanel"] > div')
    if (body) list.children[Number(index)]?.append(...body.childNodes)
    list.hidden = false
    preview.replaceWith(list)
  }
  const key = list.dataset.docsBoundKey
  const install = list.hasAttribute("data-docs-package-install")
  const preference = install ? "packageManager" : list.dataset.docsPreference
  const choiceKey = key ?? preference
  const binding =
    choiceKey && mayReadPageContext("Tabs", choiceKey)
      ? bridge?.(
          "Tabs",
          list.dataset.docsBoundScope ? JSON.parse(list.dataset.docsBoundScope) : undefined,
          signal,
          {
            section: list.closest<HTMLElement>("[data-docs-context-section]")?.dataset
              .docsContextSection,
          },
        )
      : undefined
  if (key && !binding) return
  const panels = Array.from(list.children, (item, index) => {
    const heading = item.firstElementChild
    const label = heading?.textContent.trim() ?? ""
    const value = contentTabValue(index, label, {
      value: (item as HTMLElement).dataset.docsTabValue,
      install,
      preference,
    })
    return {
      item,
      label,
      value,
      nodes: Array.from(item.childNodes).filter((node) => node !== heading),
    }
  })
  const model = createContentTabsModel(
    panels,
    choiceKey && binding
      ? contextChoice(binding, choiceKey)
      : preference
        ? {
            current: () => pageContext()[preference],
            available: (value) => supportedChoice(preference, value),
            select: (value) => selectChoice(preference, value),
            subscribe(listener) {
              const lifetime = new AbortController()
              watchPackageManager(listener, lifetime.signal)
              return () => lifetime.abort()
            },
          }
        : undefined,
  )
  if (!model) return
  return { model, panels, code: install || list.hasAttribute("data-docs-code-tabs") }
}

export function mountBoundCases(signal: AbortSignal, bridge?: IslandContext) {
  for (const panel of document.querySelectorAll<HTMLElement>("[data-docs-bound-case]")) {
    const when = JSON.parse(panel.dataset.docsBoundCase!) as Record<string, string>
    const context = bridge?.(
      panel.dataset.docsBoundGrant ?? "Tabs",
      panel.dataset.docsBoundScope ? JSON.parse(panel.dataset.docsBoundScope) : undefined,
      signal,
      {
        section: panel.closest<HTMLElement>("[data-docs-context-section]")?.dataset
          .docsContextSection,
      },
    )
    if (context)
      signal.addEventListener(
        "abort",
        observeBoundCase(context, when, (active) => {
          panel.hidden = !active
        }),
        { once: true },
      )
  }
}
