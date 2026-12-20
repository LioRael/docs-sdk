import { createSignal, onCleanup, untrack } from "solid-js"
import { render } from "@solidjs/web"
import { Select } from "./control-select.ts"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { appearanceIcons, appearanceValues } from "@docs-sdk-dev/web/appearance"
import { createSelectWidthTransition } from "./select-width.ts"
import { prefer, preference } from "./preference.ts"

export function mount(host: HTMLElement, defaultOpen = false) {
  const compact = !!host.closest("[data-docs-appearance-select]")
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }

  render(() => {
    const [appearance, setAppearance] = createSignal(preference.get().value)
    const width = compact ? createSelectWidthTransition() : undefined
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
    let iconAnimations: Animation[] = []
    const stopIconMotion = () => {
      for (const animation of iconAnimations) animation.cancel()
      iconAnimations = []
    }

    onCleanup(
      preference.subscribe(({ value }) => {
        if (value === untrack(appearance)) return
        const trigger = host.querySelector<HTMLElement>('[data-slot="select-trigger"]')
        const update = () => {
          const paths =
            !reducedMotion.matches &&
            !document.documentElement.hasAttribute("data-docs-ui-motion-off")
              ? trigger?.querySelectorAll<SVGPathElement>("[data-docs-appearance-icon] path")
              : undefined
          const frames = Array.from(paths ?? [], (path, index) => {
            const style = getComputedStyle(path)
            const opacity = Number(style.opacity)
            const scale = Number(style.scale) || (opacity ? 1 : 0.9)
            return { path, opacity, scale, next: Number(appearanceValues[index] === value) }
          })
          stopIconMotion()
          setAppearance(value)
          iconAnimations = frames
            .filter(({ opacity, next }) => opacity !== next)
            .map(({ path, opacity, scale, next }) =>
              path.animate(
                [
                  { opacity, scale: String(scale), transformOrigin: "center" },
                  { opacity: next, scale: next ? "1" : "0.9", transformOrigin: "center" },
                ],
                { duration: 190, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
              ),
            )
        }
        if (trigger && width) width.change([trigger], update)
        else update()
      }),
    )
    reducedMotion.addEventListener("change", stopIconMotion)
    onCleanup(() => {
      width?.dispose()
      reducedMotion.removeEventListener("change", stopIconMotion)
      stopIconMotion()
    })
    return (
      <Select
        label={labels.appearance}
        showLabel={!compact}
        items={appearanceValues.map((value) => ({ value, label: names[value] }))}
        value={appearance()}
        defaultOpen={defaultOpen}
        onValueChange={prefer}
        popup={{
          class: compact ? "docs-control-menu docs-control-menu--appearance" : "docs-control-menu",
          sideOffset: 4,
        }}
        leading={
          compact ? (
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              data-docs-appearance-icon=""
            >
              {appearanceValues.map((value) => (
                <path d={appearanceIcons[value]} opacity={value === appearance() ? 1 : 0} />
              ))}
            </svg>
          ) : undefined
        }
      />
    )
  }, host)
  host.hidden = false
}
