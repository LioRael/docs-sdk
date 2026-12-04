export function mountTheme(root: Document, signal: AbortSignal) {
  const marker = root.querySelector<HTMLElement>('[data-docs-plugin="reading-marker"]')
  if (!marker) return
  marker.dataset.mounted = "true"
  signal.addEventListener("abort", () => delete marker.dataset.mounted, { once: true })
}
