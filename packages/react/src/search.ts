"use client"

import {
  createElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/react/command"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import type { SearchResult } from "@docs-sdk-dev/core/reader"

type Hit = Pick<SearchResult, "route" | "title" | "heading" | "subheading" | "snippet">

export function SectionSearch({
  search,
  navigate,
  label = "Search documentation",
  initialQuery,
  inputId,
}: {
  search(text: string, signal: AbortSignal): Promise<readonly Hit[]>
  navigate(route: string): void
  label?: string
  initialQuery?: string
  inputId?: string
}): ReactNode {
  const actions = useRef({ search, navigate })
  useEffect(() => {
    actions.current = { search, navigate }
  }, [search, navigate])
  const store = useMemo(
    () =>
      createSearchStore<Hit>({
        initialQuery,
        search: (text, { signal }) => actions.current.search(text, signal),
        select: (hit) => actions.current.navigate(hit.route),
      }),
    [initialQuery],
  )
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.serverSnapshot)
  useEffect(() => {
    if (initialQuery) void store.query(initialQuery)
    return store.cancel
  }, [store, initialQuery])
  const message =
    state.status === "loading"
      ? "Searching…"
      : state.status === "error"
        ? "Search failed"
        : state.text.trim()
          ? "No results"
          : "Enter a search term"
  return createElement(
    Command,
    {
      filter: false,
      query: state.text,
      onQueryChange: store.query,
      onAction: (route) => {
        const hit = state.results.find((item) => item.route === route)
        if (hit) store.select(hit)
      },
    },
    createElement(CommandInput, { id: inputId, "aria-label": label, placeholder: label }),
    createElement(CommandEmpty, null, message),
    createElement(
      CommandList,
      null,
      state.results.map((hit) => {
        const name = [hit.title, hit.heading, hit.subheading].filter(Boolean).join(" › ")
        return createElement(CommandItem, { key: hit.route, value: hit.route, label: name }, name)
      }),
    ),
  )
}

export function SearchDialog({
  endpoint,
  basePath = "",
  label = "Search documentation",
}: {
  endpoint: string
  basePath?: string
  label?: string
}): ReactNode {
  const inputId = useId()
  return createElement(
    Dialog,
    null,
    createElement(DialogTrigger, { className: "search" }, label),
    createElement(
      DialogContent,
      { className: "search-dialog", initialFocus: () => document.getElementById(inputId) },
      createElement(DialogTitle, null, label),
      createElement(SectionSearch, {
        label,
        inputId,
        async search(text, signal) {
          const query = new URL(endpoint, location.href)
          query.searchParams.set("q", text)
          const response = await fetch(query, { signal })
          if (!response.ok) throw new Error("Search request failed.")
          return response.json() as Promise<readonly Hit[]>
        },
        navigate: (route) => {
          location.assign(basePath + route)
        },
      }),
      createElement(DialogClose, null, "Close"),
    ),
  )
}
