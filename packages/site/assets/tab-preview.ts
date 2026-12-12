// Runs before the initial paint and on detached soft-navigation pages. Keep the original
// list and panel nodes intact so the enhancer can adopt them without parsing HTML again.
export function prepareTabPreviews(page: Document, params: URLSearchParams) {
  if (!page.documentElement.hasAttribute("data-docs-islands-theme")) return
  for (const list of page.querySelectorAll<HTMLElement>(".prose ul[data-docs-tabs]")) {
    if (list.hidden || list.closest("[data-docs-react-native]")) continue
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
    preview.className = "docs-tabs"
    const tabs = page.createElement("div")
    preview.dataset.docsTabPreview = String(selected)
    tabs.dataset.slot = "tabs"
    if (install) preview.dataset.docsPackageInstall = ""
    if (install || list.hasAttribute("data-docs-code-tabs")) preview.dataset.docsCodeTabs = ""
    const row = page.createElement("div")
    row.role = "tablist"
    row.inert = true
    row.setAttribute("aria-hidden", "true")
    labels.forEach((label, index) => {
      const tab = page.createElement("button")
      tab.type = "button"
      tab.role = "tab"
      tab.textContent = label
      if (index === selected) tab.ariaSelected = "true"
      row.append(tab)
    })
    // Use the live panel structure so that code frames, captions and regular
    // content share their final styles. The original list stays available for activation.
    const panel = page.createElement("div")
    const body = page.createElement("div")
    panel.role = "tabpanel"
    panel.dataset.selected = ""
    const item = panels[selected]!
    body.append(...Array.from(item.childNodes).filter((node) => node !== item.firstElementChild))
    panel.append(body)
    tabs.append(row, panel)
    list.before(preview)
    list.hidden = true
    preview.append(tabs, list)
  }
}
