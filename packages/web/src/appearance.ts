import type { Appearance } from "@docs-sdk-dev/core/theme"
import { createColorScheme, createLocalStorage } from "@ui-sdk/core"

const storageKey = "docs-sdk:appearance"
export const appearanceValues = ["system", "light", "dark"] as const satisfies readonly Appearance[]
export const appearanceIcons: Record<Appearance, string> = {
  system: "M3 4h18v13H3zM8 21h8m-4-4v4",
  light:
    "M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z",
  dark: "M20.9 13.35A8.8 8.8 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z",
}
export const appearanceLabels: Record<Appearance, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
}

// Keep the existing root attribute contract, including its absence in system mode.
export const appearanceScript = `try{const p=localStorage.getItem(${JSON.stringify(storageKey)}),r=document.documentElement;if(p==="system")delete r.dataset.docsTheme;else if(p==="light"||p==="dark")r.dataset.docsTheme=p}catch{}`

export function outlineAppearanceLocation({
  compact,
  narrow,
  outline,
  drawer,
}: {
  compact: boolean
  narrow: boolean
  outline: boolean
  drawer: boolean
}): "outline" | "drawer" | "article-end" {
  if (compact && drawer) return "drawer"
  return !compact && !narrow && outline ? "outline" : "article-end"
}

export function createAppearance(defaultAppearance: Appearance = "system") {
  const preference = createColorScheme({
    defaultValue: defaultAppearance,
    storage: createLocalStorage(storageKey),
  })
  return {
    ...preference,
    select(value: string | null | undefined) {
      const choice = appearanceValues.find((option) => option === value)
      return choice === undefined ? false : preference.set(choice)
    },
    applyTo(root: HTMLElement) {
      const apply = ({ value }: typeof preference.initialState) => {
        if (value === "system") delete root.dataset.docsTheme
        else root.dataset.docsTheme = value
      }
      const unsubscribe = preference.subscribe(apply)
      apply(preference.get())
      return unsubscribe
    },
  }
}

export interface ThemeSwitcherOptions<Node> {
  defaultAppearance?: Appearance
  label?: string
  labels?: Record<Appearance, string>
  renderOption?(value: Appearance): Node
  preference?: ReturnType<typeof createAppearance>
}
