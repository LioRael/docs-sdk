import { outlineAppearanceLocation } from "@docs-sdk-dev/web/appearance"

const locationAttribute = "data-docs-appearance-location"
// The shell owns the controls even when the active slot is in a route region.
export function placeSiteAppearance(incomingLayout?: ParentNode) {
  const root = document.documentElement
  if (!root.hasAttribute("data-docs-islands-site")) return
  const controls = document.querySelectorAll<HTMLElement>(
    `[${locationAttribute}] > [data-docs-appearance]`,
  )
  if (!controls.length) return

  const style = getComputedStyle(root)
  const mobile = style.getPropertyValue("--islands-mobile-breakpoint").trim() || "760px"
  const narrow = style.getPropertyValue("--docs-layout-narrow-breakpoint").trim() || "1120px"
  const compact = matchMedia(`(width <= ${mobile})`).matches
  const slot = (name: string) => {
    const scope =
      incomingLayout && (name === "outline" || name === "article-end") ? incomingLayout : document
    return scope.querySelector(`[${locationAttribute}="${name}"]`)
  }

  const footerMode = compact ? root.dataset.docsMobileFooter : root.dataset.docsFooter
  const configured = root.dataset.docsAppearancePlacement ?? "auto"
  const placement =
    configured === "auto"
      ? !root.hasAttribute("data-docs-islands-theme") || footerMode === "fixed"
        ? "footer"
        : "outline"
      : configured
  let destination = slot(placement)

  if (placement === "outline") {
    destination = slot(
      outlineAppearanceLocation({
        compact,
        narrow: matchMedia(`(width <= ${narrow})`).matches,
        outline: !!destination,
        drawer: !!slot("drawer"),
      }),
    )
  } else if (placement === "sidebar" && compact) {
    destination = slot("drawer")
  }
  destination ??= slot("footer")
  for (const control of controls) {
    // Keep the host out of focus and the accessibility tree for a hidden placement.
    control.inert = placement === "hidden"
    if (destination && control.parentNode !== destination) destination.append(control)
  }
}
