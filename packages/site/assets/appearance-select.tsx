import { render } from "@solidjs/web"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { readClientLabels } from "./labels.ts"
import { appearance, prefer } from "./preference.ts"

export function mount(host: HTMLElement) {
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  const themes = ["system", "light", "dark"] as const
  render(
    () => (
      <Select value={appearance()} onValueChange={prefer}>
        <SelectLabel>{labels.appearance}</SelectLabel>
        <SelectTrigger>
          <SelectValue>{names[appearance()]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {themes.map((value) => (
            <SelectItem value={value}>{names[value]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    ),
    host,
  )
  host.hidden = false
}
