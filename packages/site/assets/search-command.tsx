import { languageName } from "@docs-sdk-dev/core"
import { searchHighlightParts } from "@docs-sdk-dev/web/search-behavior"
import { Select } from "./control-select.ts"
import { DimensionIcon } from "./dimension-label.tsx"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
import { For, Show } from "solid-js"
import type { SearchFilters } from "./search-index.ts"

/** A result's text with the query's words marked, matched as ranking matches them. Text stays text: nothing is parsed as HTML. */
export function Marked(props: { text: string; query: string; locale?: string }) {
  const parts = () => searchHighlightParts(props.text, props.query, props.locale)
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
  filter?: "section" | "tags"
  filters: SearchFilters
  section?: string
  keepSection?: boolean
  tags: readonly string[]
  labels: { section: string; allSections: string; tags: string }
  onSectionChange(value: string | undefined): void
  onTagsChange(value: string[]): void
}) {
  const sections = () => [{ value: "", label: props.labels.allSections }, ...props.filters.sections]
  return (
    <>
      <Show
        when={props.filter !== "tags" && (props.keepSection || props.filters.sections.length > 1)}
      >
        <div
          class="search-language search-section"
          data-collapsed={props.keepSection && props.filters.sections.length < 2 ? "" : undefined}
          inert={props.keepSection && props.filters.sections.length < 2}
        >
          <Select
            label={props.labels.section}
            items={sections()}
            value={props.section ?? ""}
            onValueChange={(value) => props.onSectionChange(value || undefined)}
            popup={{
              class: "docs-control-menu docs-control-menu--search",
              side: props.keepSection ? "bottom" : "top",
              sideOffset: 4,
            }}
          />
        </div>
      </Show>
      <Show when={props.filter !== "section" && props.filters.tags.length}>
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

export function SearchChoice(props: {
  items: readonly { value: string; label: string; description?: string }[]
  value?: string
  label: string
  class?: string
  islands?: boolean
  localeIcon?: boolean
  product?: boolean
  onChange(value: string | null): void
}) {
  return (
    <div class={props.class ?? "search-language"}>
      <Select
        label={props.label}
        items={props.items}
        value={props.value}
        onValueChange={props.onChange}
        leading={props.localeIcon ? <DimensionIcon locale /> : undefined}
        renderOption={
          props.product
            ? (option) => (
                <>
                  <strong>{option.label}</strong>
                  {option.description && <small>{option.description}</small>}
                </>
              )
            : undefined
        }
        popup={{
          class: props.product
            ? "docs-control-menu docs-control-menu--product"
            : "docs-control-menu docs-control-menu--search",
          side: props.islands ? "bottom" : "top",
          sideOffset: 4,
        }}
      />
    </div>
  )
}

export function SearchLanguage(props: {
  locales: readonly string[]
  value?: string
  label: string
  islands?: boolean
  onChange(value: string | null): void
}) {
  return (
    <SearchChoice
      {...props}
      localeIcon={props.islands}
      items={props.locales.map((value) => ({ value, label: languageName(value) }))}
    />
  )
}
