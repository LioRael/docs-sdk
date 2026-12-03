export function revalidateProtectedHistory(hide: () => void) {
  const beforeRestore = (event: PageTransitionEvent) => {
    if (event.persisted) hide()
  }
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) location.reload()
  }
  window.addEventListener("pagehide", beforeRestore)
  window.addEventListener("pageshow", restore)
  return () => {
    window.removeEventListener("pagehide", beforeRestore)
    window.removeEventListener("pageshow", restore)
  }
}

export function hideProtectedPage() {
  document.documentElement.style.setProperty("display", "none", "important")
  document.body?.replaceChildren()
  document.title = "Documentation"
}
