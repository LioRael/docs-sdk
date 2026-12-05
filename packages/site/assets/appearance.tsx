import { prefer, preference } from "./preference.ts"
import { createSignal, onCleanup } from "solid-js"
import { render } from "@solidjs/web"
import { ThemeSwitcher } from "@docs-sdk-dev/solid/appearance"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"

export function mount(host: HTMLElement) {
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  if (host.classList.contains("rail-appearance")) {
    render(() => {
      const [dark, setDark] = createSignal(preference.get().resolved === "dark")
      onCleanup(preference.subscribe(({ resolved }) => setDark(resolved === "dark")))
      return (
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
      )
    }, host)
  } else if (host.classList.contains("footer-appearance")) {
    host.replaceChildren()
    render(
      () => <ThemeSwitcher preference={preference} label={labels.appearance} labels={names} />,
      host,
    )
  }
  host.hidden = false
}
