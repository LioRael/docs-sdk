import { syncAppearance } from "./preference.ts"
import { mountSearch } from "./search.tsx"

const agentMode = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("agent") === "1"
const container = document.querySelector<HTMLElement>("[data-docs-search]")

async function start() {
  const diagrams = document.querySelector<HTMLScriptElement>("script[data-docs-mermaid]")
  if (diagrams) void import("./diagrams.ts").then(module => module.mount(diagrams))
  if (agentMode) (await import("./agent.ts")).connect()
  if (container) {
    mountSearch(container)
    container.hidden = false
  }
  if (document.querySelector("details.nav-mobile, details.nav-folder, details[data-slot=edition-list]"))
    (await import("./navigation.tsx")).mount()
  if (document.querySelector("[data-docs-toc]")) (await import("./outline.ts")).mount()
  if (document.querySelector("[data-fumadocs-toc]")) {
    void import("./fumadocs-toc.ts").then(module => module.mount()).catch(error => {
      if (document.visibilityState === "visible") console.error("Could not enhance the Fumadocs outline.", error)
    })
  }
  if (document.querySelector("[data-docs-accordions]")) (await import("./accordions.tsx")).mount()
  if (document.querySelector("ul[data-docs-tabs]")) (await import("./tabs.tsx")).mount()
  if (document.querySelector("[data-docs-example]")) (await import("./examples.tsx")).mount()
  if (document.querySelector(".prose pre")) (await import("./copy.tsx")).mount()
}

syncAppearance()
const appearance = document.querySelectorAll<HTMLElement>("[data-docs-appearance]")
if (appearance.length && CSS.supports("color", "light-dark(white, black)"))
  void import("./appearance.tsx").then(module => appearance.forEach(module.mount))
void start().catch(error => {
  if (document.visibilityState === "visible") console.error("Could not enhance the documentation page.", error)
})
