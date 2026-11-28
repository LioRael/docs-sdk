// Every page loads only this bootstrap. Examples and search load when a page has them or a reader asks.
// On localhost, ?agent=1 connects the UI SDK Agent Bridge first and mounts search at once, so agents can see it.
const agentMode = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("agent") === "1"
const container = document.querySelector<HTMLElement>("[data-docs-search]")

/**
 * Search loads when a reader asks for it, so what they type before its input takes focus would be lost. Keep those
 * keys and type them into the input once it is focused. Buffering stops then, after a few seconds, or if loading fails,
 * so keys are never held back for long.
 */
function keepEarlyKeys(loading: Promise<void>) {
  let text = ""
  const stop = () => {
    window.removeEventListener("keydown", keep, true)
    document.removeEventListener("focusin", deliver)
    clearTimeout(timer)
  }
  const keep = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (event.key.length === 1) text += event.key
    else if (event.key === "Backspace") text = text.slice(0, -1)
    else return
    event.preventDefault()
  }
  const deliver = (event: FocusEvent) => {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || !input.closest("[role=dialog]")) return
    stop()
    if (!text) return
    input.value += text
    input.dispatchEvent(new Event("input", { bubbles: true }))
  }
  const timer = setTimeout(stop, 5000)
  window.addEventListener("keydown", keep, true)
  document.addEventListener("focusin", deliver)
  loading.catch(stop)
}

async function start() {
  const diagrams = document.querySelector<HTMLScriptElement>("script[data-docs-mermaid]")
  if (diagrams) void import("./diagrams.ts").then(module => module.mount(diagrams))
  if (agentMode) (await import("./agent.ts")).connect()
  if (document.querySelector("details.nav-mobile, details.nav-folder, details[data-slot=edition-list]"))
    (await import("./navigation.tsx")).mount()
  if (document.querySelector("ul[data-docs-tabs]")) (await import("./tabs.tsx")).mount()
  if (document.querySelector("[data-docs-example]")) (await import("./examples.tsx")).mount()
  if (document.querySelector(".prose pre")) (await import("./copy.tsx")).mount()
  if (!container) return
  container.hidden = false
  let loading: Promise<void> | undefined
  const open = (initiallyOpen: boolean) => loading ??= import("./search.tsx").then(module => module.mountSearch(container, initiallyOpen))
  if (agentMode) {
    await open(false)
    return
  }
  const request = () => {
    window.removeEventListener("keydown", shortcut)
    keepEarlyKeys(open(true))
  }
  const shortcut = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return
    event.preventDefault()
    // Once mounted, the dialog trigger owns the shortcut.
    request()
  }
  window.addEventListener("keydown", shortcut)
  container.querySelector("button")?.addEventListener("click", request, { once: true })
}

const appearance = document.querySelector<HTMLElement>("[data-docs-appearance]")
if (appearance && CSS.supports("color", "light-dark(white, black)"))
  void import("./appearance.tsx").then(module => module.mount(appearance))
void start()
