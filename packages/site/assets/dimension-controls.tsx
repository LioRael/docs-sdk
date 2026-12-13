import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

const retained = new Map<HTMLElement, { controller: AbortController; refresh: () => void }>()

export async function mount(
  context: Awaited<ReturnType<typeof loadScopedContext>>,
  signal: AbortSignal,
) {
  for (const [host, { controller }] of retained) {
    if (host.isConnected) continue
    controller.abort()
    retained.delete(host)
  }
  for (const item of document.querySelectorAll<HTMLElement>("[data-docs-visible-when]")) {
    const matches = Object.entries(
      JSON.parse(item.dataset.docsVisibleWhen!) as Record<string, string>,
    )
    const update = () => {
      const values = context.current()?.state.effective
      item.hidden = matches.some(([key, value]) => values?.[key] !== value)
    }
    update()
    watchPackageManager(update, signal)
  }
  for (const host of document.querySelectorAll<HTMLElement>("[data-docs-switcher]")) {
    const mounted = retained.get(host)
    if (mounted) {
      mounted.refresh()
      continue
    }
    const name = host.dataset.docsSwitcher!
    const edition = host.dataset.docsKind === "edition"
    const label = host.getAttribute("aria-label") ?? name
    const status = document.createElement("span")
    status.setAttribute("role", "status")
    host.append(status)
    const describe = () => {
      const current = context.current()
      // Edition notices describe the URL already displayed, not a choice awaiting navigation.
      const reason = current?.state.reasons.find(
        (reason) =>
          reason.key === name &&
          (!edition || (reason.requested && reason.requested === current.options.requested[name])),
      )
      status.textContent = reason
        ? [reason.requested, reason.resolved].filter(Boolean).join(" → ")
        : ""
    }
    describe()
    if (edition) {
      watchPackageManager(describe, signal)
      signal.addEventListener("abort", () => status.remove(), { once: true })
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
    if (signal.aborted || !host.isConnected) {
      status.remove()
      if (signal.aborted) return
      continue
    }
    const controller =
      host.closest("[data-docs-nav]") && !host.closest("main") ? new AbortController() : undefined
    const lifetime = controller?.signal ?? signal
    watchPackageManager(describe, lifetime)
    lifetime.addEventListener("abort", () => status.remove(), { once: true })
    const refresh = await mountPreference(host, name, label, context, lifetime)
    if (signal.aborted || !host.isConnected) {
      controller?.abort()
      continue
    }
    if (controller) {
      host.dataset.docsRetainChoice = ""
      retained.set(host, {
        controller,
        refresh() {
          describe()
          refresh()
        },
      })
    }
  }
}
