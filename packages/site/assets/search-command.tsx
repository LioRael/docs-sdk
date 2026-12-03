import { languageName, matchedRanges } from "@docs-sdk-dev/core/reader"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
import { For, Show } from "solid-js"
import type { SearchFilters } from "./search-index.ts"

/** A result's text with the query's words marked, matched as ranking matches them. Text stays text: nothing is parsed as HTML. */
export function Marked(props: { text: string; query: string; locale?: string }) {
  const parts = () => {
    const pieces: (string | { mark: string })[] = []
    let position = 0
    for (const [start, end] of matchedRanges(props.text, props.query, props.locale)) {
      if (start > position) pieces.push(props.text.slice(position, start))
      pieces.push({ mark: props.text.slice(start, end) })
      position = end
    }
    if (position < props.text.length) pieces.push(props.text.slice(position))
    return pieces
  }
  return (
    <For each={parts()}>
      {(piece) => (typeof piece === "string" ? piece : <mark>{piece.mark}</mark>)}
    </For>
  )
}

/**
 * Narrow results to one top-level section and to pages with any of the chosen tags. Each control appears only when the
 * index offers it: a site without tags shows no tag buttons.
 */
export function SearchFilterControls(props: {
  filters: SearchFilters
  section?: string
  tags: readonly string[]
  labels: { section: string; allSections: string; tags: string }
  onSectionChange(value: string | undefined): void
  onTagsChange(value: string[]): void
}) {
  const sections = () => [{ value: "", label: props.labels.allSections }, ...props.filters.sections]
  return (
    <>
      <Show when={props.filters.sections.length > 1}>
        <div class="search-language search-section">
          <Select
            virtualFocus
            items={sections()}
            value={props.section ?? ""}
            onValueChange={(value) => props.onSectionChange(value || undefined)}
          >
            <SelectLabel>{props.labels.section}</SelectLabel>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent side="top">
              <For each={sections()}>
                {(item) => <SelectItem value={item.value}>{item.label}</SelectItem>}
              </For>
            </SelectContent>
          </Select>
        </div>
      </Show>
      <Show when={props.filters.tags.length}>
        <ToggleGroup
          multiple
          class="search-tags"
          aria-label={props.labels.tags}
          value={[...props.tags]}
          onValueChange={(value) => props.onTagsChange(value)}
        >
          <For each={props.filters.tags}>{(tag) => <Toggle value={tag}>{tag}</Toggle>}</For>
        </ToggleGroup>
      </Show>
    </>
  )
}

export { SectionSearch } from "@docs-sdk-dev/solid/search-ui"

export function SearchLanguage(props: {
  locales: readonly string[]
  value?: string
  label: string
  onChange(value: string | null): void
}) {
  const languages = () => props.locales.map((value) => ({ value, label: languageName(value) }))
  return (
    <div class="search-language">
      <Select virtualFocus items={languages()} value={props.value} onValueChange={props.onChange}>
        <SelectLabel>{props.label}</SelectLabel>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent side="top">
          <For each={languages()}>
            {(item) => <SelectItem value={item.value}>{item.label}</SelectItem>}
          </For>
        </SelectContent>
      </Select>
    </div>
  )
}
