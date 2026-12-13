/** Keep a control mounted after a navigation row centered on that row's actual height. */
export function observeSidebarRows() {
  const slots = new Map<HTMLElement, HTMLElement>()
  const observer = new ResizeObserver((entries) => {
    const positions: { slot: HTMLElement; center: number }[] = []
    for (const { target } of entries) {
      if (!(target instanceof HTMLElement)) continue
      const slot = slots.get(target)
      if (!slot) continue
      const row = target.getBoundingClientRect()
      if (row.height > 0)
        positions.push({
          slot,
          center: row.top + row.height / 2 - slot.getBoundingClientRect().top,
        })
    }
    for (const { slot, center } of positions)
      slot.style.setProperty("--docs-dev-sidebar-row-center", `${center}px`)
  })

  function clear(row: HTMLElement) {
    row.removeAttribute("data-docs-sidebar-tools-aligned")
    row.style.removeProperty("--docs-dev-sidebar-reading-inset")
  }

  return {
    observe(row: HTMLElement, slot: HTMLElement) {
      const parent = row.parentElement
      const inset = getComputedStyle(row).paddingInlineEnd
      if (inset.endsWith("px")) row.style.setProperty("--docs-dev-sidebar-reading-inset", inset)
      if (parent) {
        const style = getComputedStyle(parent)
        if (
          style.rowGap.endsWith("px") &&
          (style.display.includes("grid") || style.flexDirection.startsWith("column"))
        ) {
          slot.style.setProperty("--docs-dev-sidebar-slot-gap", style.rowGap)
        }
      }
      row.setAttribute("data-docs-sidebar-tools-aligned", "")
      slots.set(row, slot)
      observer.observe(row)
    },
    unobserve(row: HTMLElement) {
      slots.delete(row)
      observer.unobserve(row)
      clear(row)
    },
    disconnect() {
      observer.disconnect()
      for (const row of slots.keys()) clear(row)
      slots.clear()
    },
  }
}
