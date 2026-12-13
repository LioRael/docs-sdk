/** Keep the native details fallback and the enhanced drawer on the same dismissal policy. */
export function watchDrawer(
  host: HTMLElement,
  trigger: () => HTMLElement,
  open: () => boolean,
  setOpen: (value: boolean) => void,
) {
  const outside = (event: MouseEvent | FocusEvent) => {
    const target = event.target
    // Choosing a dimension can remove the clicked option before the event reaches document.
    if (!open() || !(target instanceof Element) || event.composedPath().includes(host)) return
    // A selector can temporarily move focus into a popover outside the drawer.
    if (target.closest("[popover]:popover-open")) return
    setOpen(false)
  }
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || !open()) return
    if (host.querySelector("[popover]:popover-open")) return
    setOpen(false)
    trigger().focus()
  }
  const resize = () => {
    if (open() && !trigger().getClientRects().length) setOpen(false)
  }
  window.addEventListener("resize", resize)
  document.addEventListener("click", outside)
  document.addEventListener("focusin", outside)
  document.addEventListener("keydown", escape)
  return () => {
    window.removeEventListener("resize", resize)
    document.removeEventListener("click", outside)
    document.removeEventListener("focusin", outside)
    document.removeEventListener("keydown", escape)
  }
}
