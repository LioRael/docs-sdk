export function syncHeadingPermalinks() {
  const root = document.documentElement
  const enabled =
    root.hasAttribute("data-docs-islands-theme") && root.dataset.docsHeadingAnchors !== "off"
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    "main [data-docs-heading-anchor]",
  )) {
    const destination = link.dataset.docsHeadingAnchor
    if (!destination) continue
    if (enabled) link.setAttribute("href", destination)
    else link.removeAttribute("href")
  }
}
