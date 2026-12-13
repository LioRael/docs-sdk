import { mountCompactAppearanceEntry } from "./appearance-trigger.ts"
import { mountAppearanceEntry } from "./appearance-entry.ts"
import { placeSiteAppearance } from "./appearance-placement.ts"
import { mountSearchEntry } from "./search-entry.ts"
import { mountNavigationHoverEntry } from "./navigation-hover-entry.ts"

export function mountShellControls(
  container: HTMLElement | null,
  navigate: Parameters<typeof mountSearchEntry>[1],
  eager: boolean,
  report: (error: unknown) => void,
) {
  mountNavigationHoverEntry(report)
  if (CSS.supports("color", "light-dark(white, black)")) {
    placeSiteAppearance()
    window.addEventListener("resize", () => placeSiteAppearance(), { passive: true })
    for (const host of document.querySelectorAll<HTMLElement>("[data-docs-appearance]")) {
      const compact = host.closest("[data-docs-appearance-select]")
      if (compact && host.matches(".footer-appearance")) {
        const control = host.querySelector<HTMLElement>("[data-docs-appearance-control]") ?? host
        mountCompactAppearanceEntry(control, report, () => import("./appearance-select.tsx"))
        host.hidden = false
        continue
      }
      if (!compact && host.matches(".footer-appearance:not([data-docs-appearance-eager])")) {
        mountAppearanceEntry(host, report)
        continue
      }
      const control =
        !compact && host.matches(".rail-appearance, .footer-appearance")
          ? import("./appearance.tsx")
          : import("./appearance-select.tsx")
      void control.then((module) => module.mount(host)).catch(report)
    }
  }
  if (container?.hasAttribute("data-docs-search-delegated")) {
    document.addEventListener("click", (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest("[data-docs-search-proxy] button")
      ) {
        container.querySelector<HTMLButtonElement>(":scope > button")?.click()
      }
    })
  }
  return container ? mountSearchEntry(container, navigate, eager, report) : undefined
}
