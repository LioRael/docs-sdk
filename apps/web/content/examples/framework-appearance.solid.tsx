import { createEffect, createSignal } from "solid-js"
import type { Appearance } from "@docs-sdk-dev/core/theme"
import { createAppearance } from "@docs-sdk-dev/web/appearance"
import { ThemeSwitcher } from "@docs-sdk-dev/solid/appearance"
import "./_shared/demo.css"

export default function AppearanceExample() {
  const preference = createAppearance()
  const [appearance, setAppearance] = createSignal<Appearance>("system")
  createEffect(
    () => preference,
    (current) => {
      setAppearance(current.get().value)
      return current.subscribe((state) => setAppearance(state.value))
    },
  )
  return (
    <div class="framework-demo">
      <ThemeSwitcher
        preference={preference}
        label="Example appearance"
        renderOption={(value) => value}
      />
      <output>Preference {appearance()}</output>
    </div>
  )
}
