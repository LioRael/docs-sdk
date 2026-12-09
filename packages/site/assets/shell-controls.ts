import { mountAppearanceEntry, mountCompactAppearanceEntry } from "./appearance-entry.ts"
import { placeSiteAppearance } from "./appearance-placement.ts"
import { mountSearchEntry } from "./search-entry.ts"

export function mountShellControls(
  container: HTMLElement | null,
  navigate: Parameters<typeof mountSearchEntry>[1],
  eager: boolean,
  report: (error: unknown) => void,
) {
  const root = document.documentElement
  if (root.hasAttribute("data-docs-islands-site")) {
    const activate = (event: PointerEvent) => {
      if (
        event.pointerType === "touch" ||
        !root.hasAttribute("data-docs-islands-theme") ||
        !(event.target instanceof Element) ||
        !event.target.closest(
          ".bar nav, .sidebar, .outline, .islands-compact-outline, .docs-control-menu",
        )
      )
        return
      document.removeEventListener("pointerover", activate)
      void import("./navigation-hover.ts")
        .then(({ startNavigationHover }) => startNavigationHover(event))
        .catch(report)
    }
    document.addEventListener("pointerover", activate, { passive: true })
  }
  if (CSS.supports("color", "light-dark(white, black)")) {
    placeSiteAppearance()
    window.addEventListener("resize", () => placeSiteAppearance(), { passive: true })
    if (root.hasAttribute("data-docs-islands-site")) {
      // The persistent appearance control follows changes to the live chrome as well as routes.
      new MutationObserver(() => placeSiteAppearance()).observe(root, {
        attributeFilter: [
          "data-docs-appearance-placement",
          "data-docs-footer",
          "data-docs-mobile-footer",
          "data-docs-islands-theme",
        ],
      })
    }
    for (const host of document.querySelectorAll<HTMLElement>("[data-docs-appearance]")) {
      const compact = host.closest("[data-docs-appearance-select]")
      if (compact && host.matches(".footer-appearance")) {
        mountCompactAppearanceEntry(host, report)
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
  return container ? mountSearchEntry(container, navigate, eager, report) : undefined
}
