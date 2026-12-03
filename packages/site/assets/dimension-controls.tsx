import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { DimensionSelect } from "@docs-sdk-dev/solid/dimension-picker"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

export function mount(context: Awaited<ReturnType<typeof loadScopedContext>>, signal: AbortSignal) {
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
          if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
            return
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
    const fallback = host.querySelector("ul")
    const container = document.createElement("div")
    host.append(container)
    const dispose = render(() => {
      const [choices, refresh] = createSignal(context.choices(name))
      watchPackageManager(() => refresh(context.choices(name)), signal)
      return (
        <DimensionSelect
          label={label}
          choices={choices()}
          select={(value) => context.choose(name, value)}
        />
      )
    }, container)
    if (fallback) fallback.hidden = true
    signal.addEventListener(
      "abort",
      () => {
        dispose()
        container.remove()
        if (fallback) fallback.hidden = false
      },
      { once: true },
    )
  }
}
