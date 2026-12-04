import { createSignal, Show } from "solid-js"
import { render } from "@solidjs/web"
import { DimensionSelect } from "@docs-sdk-dev/solid/dimension-picker"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

export function mountPreference(
  host: HTMLElement,
  name: string,
  label: string,
  context: Awaited<ReturnType<typeof loadScopedContext>>,
  signal: AbortSignal,
) {
  const fallback = host.querySelector("ul")
  const container = document.createElement("div")
  host.append(container)
  const dispose = render(() => {
    const [choices, refresh] = createSignal(context.choices(name))
    watchPackageManager(() => {
      const next = context.choices(name)
      host.hidden = !next.length
      refresh(next)
    }, signal)
    host.hidden = !context.choices(name).length
    return (
      <Show when={choices().length}>
        <DimensionSelect
          label={label}
          choices={choices()}
          select={(value) => context.choose(name, value)}
        />
      </Show>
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
