import { languageName } from "@docs-sdk-dev/core/reader"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { For } from "solid-js"

export { SectionSearch } from "@docs-sdk-dev/framework-solid/search-ui"

export function SearchLanguage(props: {
  locales: readonly string[]
  value?: string
  label: string
  onChange(value: string | null): void
}) {
  const languages = () => props.locales.map(value => ({ value, label: languageName(value) }))
  return <div class="search-language">
    <Select virtualFocus items={languages()} value={props.value} onValueChange={props.onChange}>
      <SelectLabel>{props.label}</SelectLabel>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent side="top"><For each={languages()}>{item => <SelectItem value={item.value}>{item.label}</SelectItem>}</For></SelectContent>
    </Select>
  </div>
}
