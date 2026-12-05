import { mountAppearanceEntry } from "./appearance-entry.ts"
import { mountSearchEntry } from "./search-entry.ts"

export function mountShellControls(
  container: HTMLElement | null,
  navigate: Parameters<typeof mountSearchEntry>[1],
  eager: boolean,
  report: (error: unknown) => void,
) {
  if (CSS.supports("color", "light-dark(white, black)")) {
    for (const host of document.querySelectorAll<HTMLElement>("[data-docs-appearance]")) {
      if (host.matches(".footer-appearance:not([data-docs-appearance-eager])")) {
        mountAppearanceEntry(host, report)
        continue
      }
      const control = host.matches(".rail-appearance, .footer-appearance")
        ? import("./appearance.tsx")
        : import("./appearance-select.tsx")
      void control.then((module) => module.mount(host)).catch(report)
    }
  }
  return container ? mountSearchEntry(container, navigate, eager, report) : undefined
}
