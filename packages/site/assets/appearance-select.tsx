import { createSignal, onCleanup } from "solid-js"
import { render } from "@solidjs/web"
import {
  Select,
  SelectContent,
  SelectList,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { appearanceValues } from "@docs-sdk-dev/web/appearance"
import { prefer, preference } from "./preference.ts"

export function mount(host: HTMLElement) {
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }

  render(() => {
    const [appearance, setAppearance] = createSignal(preference.get().value)
    onCleanup(preference.subscribe(({ value }) => setAppearance(value)))
    return (
      <Select
        items={appearanceValues.map((value) => ({ value, label: names[value] }))}
        value={appearance()}
        onValueChange={prefer}
      >
        <SelectLabel>{labels.appearance}</SelectLabel>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectList />
        </SelectContent>
      </Select>
    )
  }, host)
  host.hidden = false
}
