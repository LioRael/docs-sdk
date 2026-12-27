import { createComponent, createMemo, onCleanup, For, untrack } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/solid/command"
import { shouldSearch } from "@docs-sdk-dev/web/internal/search-input"
import {
  groupSectionSearchResults,
  sectionSearchLabel,
  sectionSearchMessage,
  sectionSearchResults,
  type SectionSearchHit,
  type SectionSearchOptions,
  type SectionSearchResult,
  type SectionSearchSlots,
} from "@docs-sdk-dev/web/search-behavior"

import { createSearchBehavior } from "./search-behavior.js"

export type SectionSearchProps = SectionSearchOptions &
  SectionSearchSlots<JSX.Element, () => string>

export function SectionSearch(props: SectionSearchProps) {
  const behavior = createSearchBehavior<SectionSearchHit>({
    initialQuery: props.initialQuery,
    searchOnEmpty: untrack(() => props.searchOnEmpty),
    events: untrack(() => props.events),
    search: (text, { signal }) => props.search(text, signal),
    select: (hit) => props.navigate(hit.route),
  })
  const { query, text, results, status } = behavior
  const groups = createMemo(() =>
    groupSectionSearchResults(sectionSearchResults(results()), props.groupLabel),
  )
  onCleanup(behavior.destroy)

  const items = (results: readonly SectionSearchResult[]) =>
    For({
      each: results,
      children(result) {
        return createComponent(CommandItem, {
          value: result.value,
          label: result.label,
          onSelect: () => behavior.select(result.hit),
          get children() {
            return props.renderResult ? props.renderResult(result.hit, result, text) : result.label
          },
        })
      },
    })
  return createComponent(Command, {
    "data-docs-section-search": "",
    filter: false,
    get status() {
      const state = status()
      return state === "loading" || state === "error" ? state : "idle"
    },
    get query() {
      return text()
    },
    onQueryChange(next, details) {
      if (shouldSearch(next, details)) void query(next)
    },
    get children() {
      const input = createComponent(CommandInput, {
        get id() {
          return props.inputId
        },
        get "aria-label"() {
          return props.label ?? sectionSearchLabel
        },
        get placeholder() {
          return props.placeholder ?? props.label ?? sectionSearchLabel
        },
        ref: props.inputRef,
      })
      return [
        props.renderInput ? props.renderInput(input, text, () => void query("")) : input,
        createComponent(CommandEmpty, {
          class: props.emptyClass,
          children: () => sectionSearchMessage(status(), text(), props),
        }),
        createComponent(CommandList, {
          class: props.listClass,
          get children() {
            return For({
              get each() {
                return groups()
              },
              children(group) {
                if (!group.label) return items(group.results)
                return createComponent(CommandGroup, {
                  get children() {
                    return [
                      createComponent(CommandGroupLabel, { children: group.label }),
                      items(group.results),
                    ]
                  },
                })
              },
            })
          },
        }),
        props.renderFooter?.(text, () => void query(text())),
      ]
    },
  })
}
