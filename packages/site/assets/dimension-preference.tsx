import { createMemo } from "solid-js"
import { mountDimensionControl } from "@docs-sdk-dev/solid/internal/dimension-control"
import { createDimensionSelectModel } from "@docs-sdk-dev/web/dimension"
import { SelectEntry } from "./select-entry.tsx"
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
  const labeled = !!host.closest(".docs-header-dimensions, .docs-mobile-switchers")
  return mountDimensionControl(
    host,
    {
      choices: () => context.choices(name),
      subscribe: watchPackageManager,
      control(choices) {
        const model = createMemo(() => createDimensionSelectModel(choices()))
        return (
          <SelectEntry
            label={label}
            items={model().items}
            value={model().value}
            leading={
              labeled ? (
                <DimensionLabel label={label} integration={name === "integration"} />
              ) : undefined
            }
            popup={{
              class: labeled
                ? "docs-control-menu docs-control-menu--dimension"
                : "docs-control-menu",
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
        )
      },
    },
    signal,
  )
}
