import { createSignal, Show } from "solid-js"
import { render } from "@solidjs/web"
import { createDimensionSelectModel } from "@docs-sdk-dev/web/dimension"
import { Select } from "./control-select.ts"
import { DimensionLabel } from "./dimension-label.tsx"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

export function mountPreference(
  host: HTMLElement,
  name: string,
  label: string,
  context: Awaited<ReturnType<typeof loadScopedContext>>,
  signal: AbortSignal,
) {
  if (signal.aborted) return () => {}
  const fallback = host.querySelector("ul")
  const container = document.createElement("div")
  host.append(container)
  const labeled = !!host.closest(".docs-header-dimensions, .docs-mobile-switchers")
  const [model, setModel] = createSignal(createDimensionSelectModel([]))
  function refresh() {
    const choices = context.choices(name)
    host.hidden = !choices.length
    setModel(createDimensionSelectModel(choices))
  }
  refresh()
  const dispose = render(
    () => (
      <Show when={model().items.length}>
        <Select
          label={label}
          items={model().items}
          value={model().value}
          leading={
            labeled ? (
              <DimensionLabel label={label} integration={name === "integration"} />
            ) : undefined
          }
          popup={{
            class: labeled ? "docs-control-menu docs-control-menu--dimension" : "docs-control-menu",
            sideOffset: 4,
          }}
          onValueChange={(value, source) =>
            model().select(value, (next) =>
              context.choose(
                name,
                next,
                source === "mouse" || source === "touch" || source === "pen",
              ),
            )
          }
        />
      </Show>
    ),
    container,
  )
  watchPackageManager(refresh, signal)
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
  return refresh
}
