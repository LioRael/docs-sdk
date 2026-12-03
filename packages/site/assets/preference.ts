import { createSignal } from "solid-js"
import type { Appearance } from "@docs-sdk-dev/core/theme"

const root = document.documentElement
const key = "docs-sdk:appearance"
const initial = root.dataset.docsAppearanceDefault
const fallback = initial === "dark" || initial === "light" ? initial : "system"
const [appearance, setAppearance] = createSignal<Appearance>(fallback)
export { appearance }

function apply(value: string | null) {
  const next = value === "dark" || value === "light" || value === "system" ? value : fallback
  if (next === "system") delete root.dataset.docsTheme
  else root.dataset.docsTheme = next
  setAppearance(next)
}

export function prefer(value: string | null) {
  apply(value)
  try {
    if (!value || (value === "system" && fallback === "system")) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* Keep the choice for this page. */
  }
}

export function syncAppearance() {
  try {
    apply(localStorage.getItem(key))
  } catch {
    apply(null)
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== key && event.key !== null) return
    try {
      if (event.storageArea === localStorage) apply(localStorage.getItem(key))
    } catch {
      /* Storage is unavailable. */
    }
  })
}
