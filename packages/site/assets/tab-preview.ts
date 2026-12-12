// Runs before the initial paint and on detached soft-navigation pages. Keep the original
// list and panel nodes intact so the enhancer can adopt them without parsing HTML again.
export function prepareTabPreviews(page: Document, params: URLSearchParams) {
  if (!page.documentElement.hasAttribute("data-docs-islands-theme")) return
  for (const list of page.querySelectorAll<HTMLElement>(".prose ul[data-docs-tabs]")) {
    const panels = Array.from(list.children)
    const install = list.hasAttribute("data-docs-package-install")
    const preference = install ? "packageManager" : list.dataset.docsPreference
    const requested =
      preference && params.get(preference === "packageManager" ? "pm" : "ctx." + preference)
    const labels = panels.map((item) => item.firstElementChild?.textContent.trim() ?? "")
    if (!labels.length || labels.some((label) => !label)) continue
    const match = panels.findIndex(
      (item, index) =>
        requested &&
        requested ===
          (item.getAttribute("data-docs-tab-value") ??
            (install ? labels[index]!.toLowerCase() : labels[index])),
    )
    const selected = match >= 0 ? match : panels.findIndex((item) => !item.hasAttribute("hidden"))
    if (selected < 0) continue
    const preview = page.createElement("div")
    preview.dataset.docsTabPreview = ""
    if (install || list.hasAttribute("data-docs-code-tabs")) preview.dataset.docsCodeTabs = ""
    const row = page.createElement("div")
    row.dataset.docsTabLabels = ""
    row.setAttribute("aria-hidden", "true")
    labels.forEach((label, index) => {
      const tab = page.createElement("span")
      tab.textContent = label
      if (index === selected) tab.dataset.selected = ""
      row.append(tab)
    })
    panels[selected]!.setAttribute("data-docs-initial-panel", "")
    list.before(preview)
    preview.append(row, list)
  }
}
