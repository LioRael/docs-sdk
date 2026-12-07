export const revealSidebarCurrent = (sidebar: Element | null) => {
  const item = sidebar?.querySelector(".nav-desktop a[aria-current=page]")?.getBoundingClientRect()
  if (!item?.height) return
  const area = sidebar!.getBoundingClientRect()
  if (item.top < area.top || item.bottom > area.bottom)
    sidebar!.scrollTop += (item.top + item.bottom - area.top - area.bottom) / 2
}

// Keep this standalone so the same calculation can also run before the first paint.
export const sidebarScrollScript = `(${revealSidebarCurrent})(document.currentScript.parentElement)`
