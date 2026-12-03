import { createSignal } from "solid-js"
import { appearanceValues, createAppearance } from "@docs-sdk-dev/web/appearance"

const root = document.documentElement
export const preference = createAppearance(
  appearanceValues.find((value) => value === root.dataset.docsAppearanceDefault),
)
const [state, setState] = createSignal(preference.get())
export const appearance = () => state().value
export const darkAppearance = () => state().resolved === "dark"

export function prefer(value: string | null) {
  if (value === null) preference.set(preference.defaultValue)
  else preference.select(value)
}

export function syncAppearance() {
  preference.subscribe(setState)
  preference.applyTo(root)
  setState(preference.get())
}
