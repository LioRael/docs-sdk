import { appearanceValues, createAppearance } from "@docs-sdk-dev/web/appearance"

const root = document.documentElement
export const preference = createAppearance(
  appearanceValues.find((value) => value === root.dataset.docsAppearanceDefault),
)

export function prefer(value: string | null) {
  if (value === null) preference.set(preference.defaultValue)
  else preference.select(value)
}

export function syncAppearance() {
  preference.applyTo(root)
}
