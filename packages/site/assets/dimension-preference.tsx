import { createSignal } from "solid-js"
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
