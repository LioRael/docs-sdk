import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

export async function mount(
  context: Awaited<ReturnType<typeof loadScopedContext>>,
  signal: AbortSignal,
) {
  for (const host of document.querySelectorAll<HTMLElement>("[data-docs-switcher]")) {
    const name = host.dataset.docsSwitcher!
    const label = host.getAttribute("aria-label") ?? name
    const status = document.createElement("span")
    status.setAttribute("role", "status")
    host.append(status)
    const describe = () => {
      const reason = context.current()?.state.reasons.find((reason) => reason.key === name)
      status.textContent = reason
        ? [reason.requested, reason.resolved].filter(Boolean).join(" → ")
        : ""
    }
    describe()
    watchPackageManager(describe, signal)
    signal.addEventListener("abort", () => status.remove(), { once: true })
    if (host.dataset.docsKind === "edition") {
      host.addEventListener(
        "click",
        (event) => {
          if (event.defaultPrevented || !isPrimaryNavigation(event)) return
          const link =
            event.target instanceof Element &&
            event.target.closest<HTMLElement>("[data-docs-choice]")
          if (!link || !link.dataset.docsChoice || link.dataset.via === "entry") return
          event.preventDefault()
          context.choose(name, link.dataset.docsChoice)
        },
        { signal },
      )
      continue
    }
    const { mountPreference } = await import("./dimension-preference.tsx")
    if (signal.aborted) return
    mountPreference(host, name, label, context, signal)
  }
}
