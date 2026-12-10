import { render, type JSX } from "@solidjs/web"
import { createSignal, Show } from "solid-js"
import type { DimensionSelectChoice } from "@docs-sdk-dev/web/dimension"

/** Adapt one server-rendered fallback to a live Solid selector while its host owns the data. */
export function mountDimensionControl(
  host: HTMLElement,
  options: {
    choices(): readonly DimensionSelectChoice[]
    control(choices: () => readonly DimensionSelectChoice[]): JSX.Element
    subscribe(refresh: () => void, signal: AbortSignal): void
  },
  signal: AbortSignal,
) {
  if (signal.aborted) return () => {}
  const fallback = host.querySelector("ul")
  const wasHidden = host.hidden
  const fallbackWasHidden = fallback?.hidden ?? false
  const container = host.ownerDocument.createElement("div")
  host.append(container)

  const initial = options.choices()
  const [choices, setChoices] = createSignal(initial)
  host.hidden = !initial.length
  const refresh = () => {
    if (signal.aborted) return
    const next = options.choices()
    host.hidden = !next.length
    setChoices(next)
  }
  const dispose = render(
    () =>
      Show({
        get when() {
          return choices().length > 0
        },
        get children() {
          return options.control(choices)
        },
      }),
    container,
  )
  const cleanup = () => {
    dispose()
    container.remove()
    host.hidden = wasHidden
    if (fallback) fallback.hidden = fallbackWasHidden
  }
  if (signal.aborted) {
    cleanup()
    return refresh
  }
  if (fallback) fallback.hidden = true
  signal.addEventListener("abort", cleanup, { once: true })
  options.subscribe(refresh, signal)
  return refresh
}
