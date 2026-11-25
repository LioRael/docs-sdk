// Every page loads only this bootstrap. Examples and search load when a page has them or a reader asks.
if (document.querySelector("[data-docs-example]")) void import("./examples.tsx").then(module => module.mount())

const container = document.querySelector<HTMLElement>("[data-docs-search]")
if (container) {
  container.hidden = false
  let loading: Promise<void> | undefined
  const open = () => loading ??= import("./search.tsx").then(module => module.mountSearch(container))
  const shortcut = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    // Once mounted, the dialog trigger owns the shortcut.
    window.removeEventListener("keydown", shortcut)
    void open()
  }
  window.addEventListener("keydown", shortcut)
  container.querySelector("button")?.addEventListener("click", () => {
    window.removeEventListener("keydown", shortcut)
    void open()
  }, { once: true })
}
