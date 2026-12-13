import { createMemo } from "solid-js"
import { mountDimensionControl } from "@docs-sdk-dev/solid/internal/dimension-control"
import { createDimensionSelectModel } from "@docs-sdk-dev/web/dimension"
import { SelectEntry } from "./select-entry.tsx"
import { DimensionLabel } from "./dimension-label.tsx"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

export async function mountPreference(
  host: HTMLElement,
  name: string,
  label: string,
  context: Awaited<ReturnType<typeof loadScopedContext>>,
  signal: AbortSignal,
) {
  const labeled = !!host.closest(
    ".docs-header-dimensions, .docs-mobile-switchers, .docs-composition",
  )
  const presentation = host.closest<HTMLElement>("[data-presentation]")?.dataset.presentation
  const segments =
    presentation && presentation !== "picker"
      ? (await import("./dimension-segments.ts")).SegmentedControl
      : undefined
  return mountDimensionControl(
    host,
    {
      choices: () => {
        const choices = context.choices(name)
        return host.hasAttribute("data-docs-hide-single") &&
          choices.filter((choice) => choice.available).length < 2
          ? []
          : choices
      },
      subscribe: watchPackageManager,
      control(choices) {
        const model = createMemo(() => createDimensionSelectModel(choices()))
        if (segments) {
          const Control = segments
          return (
            <Control.Root
              orientation={presentation === "list" ? "vertical" : "horizontal"}
              aria-label={label}
              value={model().value}
              onValueChange={(value) => model().select(value, (next) => context.choose(name, next))}
            >
              {model().items.map((item) => (
                <Control.Item value={item.value} disabled={item.disabled}>
                  {item.label}
                </Control.Item>
              ))}
            </Control.Root>
          )
        }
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
