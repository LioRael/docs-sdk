import { appearance, prefer } from "./preference.ts"
import { render } from "@solidjs/web"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
import { createSignal } from "solid-js"
import { readClientLabels } from "./labels.ts"

export function mount(host: HTMLElement) {
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  const themes = ["system", "light", "dark"] as const
  if (host.classList.contains("rail-appearance")) {
    const media = matchMedia("(prefers-color-scheme: dark)")
    const [systemDark, setSystemDark] = createSignal(media.matches)
    media.addEventListener("change", (event) => setSystemDark(event.matches))
    const dark = () => (appearance() === "system" ? systemDark() : appearance() === "dark")
    render(
      () => (
        <button
          type="button"
          aria-label={labels.darkTheme}
          aria-pressed={dark() ? "true" : "false"}
          onClick={() => prefer(dark() ? "light" : "dark")}
        >
          <svg
            aria-hidden="true"
            data-active={!dark() ? "" : undefined}
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <svg
            aria-hidden="true"
            data-active={dark() ? "" : undefined}
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
          >
            <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
          </svg>
        </button>
      ),
      host,
    )
  } else if (host.classList.contains("footer-appearance")) {
    const icons = {
      system: "M3 4h18v13H3zM8 21h8m-4-4v4",
      light:
        "M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z",
      dark: "M20.9 13.35A8.8 8.8 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z",
    }
    render(
      () => (
        <ToggleGroup
          value={[appearance()]}
          onValueChange={(values) => prefer(values[0] ?? appearance())}
          deselectable={false}
          aria-label={labels.appearance}
        >
          {themes.map((value) => (
            <Toggle value={value} aria-label={names[value]} title={names[value]}>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d={icons[value]} />
              </svg>
            </Toggle>
          ))}
        </ToggleGroup>
      ),
      host,
    )
  }
  host.hidden = false
}
