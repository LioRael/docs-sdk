export function navigationHoverEnabled(root: HTMLElement) {
  return (
    !root.hasAttribute("data-docs-ui-motion-off") &&
    root.matches(
      '[data-docs-islands-theme], [data-docs-renderer="react"][data-docs-preset="default"]',
    )
  )
}

export function mountNavigationHoverEntry(report: (error: unknown) => void) {
  const root = document.documentElement
  if (!root.matches('[data-docs-islands-site], [data-docs-renderer="react"]')) return
  const activate = (event: PointerEvent) => {
    if (
      event.pointerType === "touch" ||
      !navigationHoverEnabled(root) ||
      !matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)")
        .matches ||
      !(event.target instanceof Element) ||
      !event.target.closest(
        '.bar nav, .sidebar, .outline, .islands-compact-outline, .docs-control-menu, [role="tablist"]',
      )
    )
      return
    document.removeEventListener("pointerover", activate)
    void import("./navigation-hover.ts")
      .then(({ startNavigationHover }) =>
        startNavigationHover(event, () => navigationHoverEnabled(root)),
      )
      .catch(report)
  }
  document.addEventListener("pointerover", activate, { passive: true })
}
