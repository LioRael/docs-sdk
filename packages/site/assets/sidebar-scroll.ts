export function revealSidebarCurrent(sidebar: Element | null) {
  const current = sidebar?.querySelector('.nav-desktop a[aria-current="page"]')
  if (!sidebar || !current) return
  const area = sidebar.getBoundingClientRect()
  const link = current.getBoundingClientRect()
  if (link.height && (link.top < area.top || link.bottom > area.bottom))
    sidebar.scrollTop += link.top - area.top - (area.height - link.height) / 2
}

// Keep this standalone so the same calculation can also run before the first paint.
export const sidebarScrollScript = `(${revealSidebarCurrent})(document.currentScript.parentElement)`
