import { appearance, prefer } from "./preference.ts"
import { render } from "@solidjs/web"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { readClientLabels } from "./labels.ts"

export function mount(host: HTMLElement) {
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  render(() => <Select value={appearance()} onValueChange={prefer}>
    <SelectLabel>{labels.appearance}</SelectLabel>
    <SelectTrigger><SelectValue>{names[appearance()]}</SelectValue></SelectTrigger>
    <SelectContent>{Object.entries(names).map(([value, name]) => <SelectItem value={value}>{name}</SelectItem>)}</SelectContent>
  </Select>, host)
  host.hidden = false
}
