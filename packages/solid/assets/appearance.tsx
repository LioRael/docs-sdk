import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { readClientLabels } from "./labels.ts"

export function mount(host: HTMLElement) {
  const labels = readClientLabels()
  const key = "docs-sdk:appearance"
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  render(() => {
    const [theme, setTheme] = createSignal<keyof typeof names>("system")
    function apply(value: string | null) {
      const next = value === "dark" || value === "light" ? value : "system"
      if (next === "system") delete document.documentElement.dataset.docsTheme
      else document.documentElement.dataset.docsTheme = next
      setTheme(next)
    }
    try { apply(localStorage.getItem(key)) } catch { apply(null) }
    window.addEventListener("storage", event => {
      if (event.key === key || event.key === null) {
        try { if (event.storageArea === localStorage) apply(event.newValue) } catch { /* Storage is unavailable. */ }
      }
    })
    return <Select value={theme()} onValueChange={value => {
      apply(value)
      try {
        if (!value || value === "system") localStorage.removeItem(key)
        else localStorage.setItem(key, value)
      } catch { /* The override still applies on this page. */ }
    }}>
      <SelectLabel>{labels.appearance}</SelectLabel>
      <SelectTrigger><SelectValue>{names[theme()]}</SelectValue></SelectTrigger>
      <SelectContent>{Object.entries(names).map(([value, name]) => <SelectItem value={value}>{name}</SelectItem>)}</SelectContent>
    </Select>
  }, host)
  host.hidden = false
}
