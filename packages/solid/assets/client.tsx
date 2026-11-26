// Every page loads only this bootstrap. Examples and search load when a page has them or a reader asks.
// On localhost, ?agent=1 connects the UI SDK Agent Bridge first and mounts search at once, so agents can see it.
const agentMode = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("agent") === "1"
const container = document.querySelector<HTMLElement>("[data-docs-search]")

async function start() {
  if (agentMode) (await import("./agent.ts")).connect()
  if (document.querySelector("[data-docs-example]")) (await import("./examples.tsx")).mount()
  if (document.querySelector(".prose pre")) (await import("./copy.ts")).mount()
  if (!container) return
  container.hidden = false
  let loading: Promise<void> | undefined
  const open = (initiallyOpen: boolean) => loading ??= import("./search.tsx").then(module => module.mountSearch(container, initiallyOpen))
  if (agentMode) {
    await open(false)
    return
  }
  const shortcut = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    // Once mounted, the dialog trigger owns the shortcut.
    window.removeEventListener("keydown", shortcut)
    void open(true)
  }
  window.addEventListener("keydown", shortcut)
  container.querySelector("button")?.addEventListener("click", () => {
    window.removeEventListener("keydown", shortcut)
    void open(true)
  }, { once: true })
}

void start()
