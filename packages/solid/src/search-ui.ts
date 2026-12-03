import { createComponent, onCleanup, For } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/solid/command"
import type { SearchResult } from "@docs-sdk-dev/core/reader"

import { createSearchBehavior } from "./search-behavior.js"

type SectionHit = Pick<SearchResult, "route" | "title" | "heading" | "subheading" | "snippet">

export function SectionSearch(props: {
  search(text: string, signal: AbortSignal): Promise<readonly SectionHit[]>
  navigate(route: string): void
  label: string
  initialQuery?: string
  inputRef?(input: HTMLInputElement): void
  placeholder?: string
  empty(query: string): string
  loading?: string
  failure: string
  renderInput?(input: JSX.Element, query: () => string, clear: () => void): JSX.Element
  renderFooter?(query: () => string, refresh: () => void): JSX.Element
  listClass?: string
  emptyClass?: string
  renderResult?(hit: SectionHit): JSX.Element
}) {
  const behavior = createSearchBehavior<SectionHit>({
    initialQuery: props.initialQuery,
    search: (text, { signal }) => props.search(text, signal),
    select: (hit) => props.navigate(hit.route),
  })
  const { query, text, results: hits, status } = behavior
  onCleanup(behavior.destroy)
  return createComponent(Command, {
    filter: false,
    get query() {
      return text()
    },
    onQueryChange: query,
    onAction: (route) => {
      const hit = hits().find((item) => item.route === route)
      if (hit) behavior.select(hit)
    },
    get children() {
      const input = createComponent(CommandInput, {
        get "aria-label"() {
          return props.label
        },
        get placeholder() {
          return props.placeholder
        },
        ref: props.inputRef,
      })
      return [
        props.renderInput ? props.renderInput(input, text, () => void query("")) : input,
        createComponent(CommandEmpty, {
          class: props.emptyClass,
          children: (state) =>
            status() === "error"
              ? props.failure
              : status() === "loading" && props.loading
                ? props.loading
                : props.empty(state.query),
        }),
        createComponent(CommandList, {
          class: props.listClass,
          get children() {
            return For({
              get each() {
                return hits()
              },
              children(hit) {
                const label = [hit.title, hit.heading, hit.subheading].filter(Boolean).join(" › ")
                return createComponent(CommandItem, {
                  value: hit.route,
                  label,
                  get children() {
                    return props.renderResult?.(hit) ?? label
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
