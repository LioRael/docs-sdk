"use client"

import {
  createContext,
  createElement,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandStatus,
} from "@ui-sdk/react/command"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { shouldSearch } from "@docs-sdk-dev/web/internal/search-input"
import {
  createSearchStore,
  groupSectionSearchResults,
  sectionSearchLabel,
  sectionSearchMessage,
  sectionSearchResults,
  type SearchBehaviorOptions,
  type SectionSearchHit,
  type SectionSearchOptions,
  type SectionSearchSlots,
} from "@docs-sdk-dev/web/search-behavior"
import type { RuntimeSearchOptions } from "@docs-sdk-dev/web/runtime"
import { fill } from "@docs-sdk-dev/web/client-labels"
import { useThemeControls } from "./theme-controls.js"
import { useDocsSearch } from "./runtime.js"

export {
  createSearchStore,
  type SearchBehaviorOptions,
  type SearchSnapshot,
} from "@docs-sdk-dev/web/search-behavior"

export function useSearchBehavior<Hit, Filters = undefined>(
  options: SearchBehaviorOptions<Hit, Filters>,
) {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  }, [options])
  const { initialQuery, historyLimit } = options
  const store = useMemo(
    () =>
      createSearchStore<Hit, Filters>({
        ...options,
        get events() {
          return latest.current.events
        },
        search: (text, request) => latest.current.search(text, request),
        select: (hit) => latest.current.select?.(hit),
      }),
    [initialQuery, historyLimit, options.searchOnEmpty],
  )
  const snapshot = useSyncExternalStore(store.subscribe, store.snapshot, store.serverSnapshot)
  useEffect(() => {
    void store.start()
    return store.cancel
  }, [store])
  return {
    ...snapshot,
    query: store.query,
    setFilters: store.setFilters,
    select: store.select,
    retry: store.retry,
    clearHistory: store.clearHistory,
  }
}

type RuntimeSearchFilters = Omit<RuntimeSearchOptions, "signal">
type RuntimeSearchHit = Awaited<ReturnType<ReturnType<typeof useDocsSearch>>>[number]

export function useRuntimeSearchBehavior(
  options: Omit<SearchBehaviorOptions<RuntimeSearchHit, RuntimeSearchFilters>, "search"> = {},
) {
  const search = useDocsSearch()
  return useSearchBehavior({
    ...options,
    search: (text, { signal, filters }) => search(text, { ...filters, signal }),
  })
}

type SearchSurface = Pick<
  ReturnType<typeof useSearchBehavior>,
  "text" | "status" | "history" | "query" | "clearHistory"
>
const SearchContext = createContext<SearchSurface | undefined>(undefined)

function SearchRoot({
  behavior,
  ...props
}: ComponentProps<typeof Command> & { behavior?: SearchSurface }) {
  if (!behavior) return createElement(Command, props)
  return createElement(
    SearchContext.Provider,
    { value: behavior },
    createElement(Command, {
      ...props,
      filter: props.filter ?? false,
      status:
        behavior.status === "loading" || behavior.status === "error" ? behavior.status : "idle",
      query: behavior.text,
      onQueryChange(text, details) {
        props.onQueryChange?.(text, details)
        if (shouldSearch(text, details)) void behavior.query(text)
      },
    }),
  )
}

function SearchLoading(props: ComponentProps<"output">) {
  const state = useContext(SearchContext)
  return !state || state.status === "loading" ? createElement("output", props) : null
}

function SearchError(props: ComponentProps<typeof CommandStatus>) {
  const state = useContext(SearchContext)
  return state?.status === "error" ? createElement(CommandStatus, props) : null
}

function SearchEmpty(props: ComponentProps<typeof CommandEmpty>) {
  const state = useContext(SearchContext)
  return state?.status === "loading" || state?.status === "error"
    ? null
    : createElement(CommandEmpty, props)
}

function SearchHistory({
  children,
}: {
  children(state: Pick<SearchSurface, "history" | "query" | "clearHistory">): ReactNode
}) {
  const state = useContext(SearchContext)
  return state?.history.length ? children(state) : null
}

export type SectionSearchProps = SectionSearchOptions & SectionSearchSlots<ReactNode, string>

export function SectionSearch(props: SectionSearchProps): ReactNode {
  const state = useSearchBehavior<SectionSearchHit>({
    initialQuery: props.initialQuery,
    searchOnEmpty: props.searchOnEmpty,
    events: props.events,
    search: (text, { signal }) => props.search(text, signal),
    select: (hit) => props.navigate(hit.route),
  })

  const labels = useThemeControls()?.labels
  const label = props.label ?? labels?.searchDocumentation ?? sectionSearchLabel
  const inputRef = useCallback(
    (element: HTMLElement | null) => {
      if (element instanceof HTMLInputElement) props.inputRef?.(element)
    },
    [props.inputRef],
  )
  const input = createElement(CommandInput, {
    id: props.inputId,
    "aria-label": label,
    placeholder: props.placeholder ?? labels?.searchPlaceholder ?? label,
    ref: props.inputRef && inputRef,
  })
  const groups = useMemo(
    () => groupSectionSearchResults(sectionSearchResults(state.results), props.groupLabel),
    [state.results, props.groupLabel],
  )
  return createElement(
    SearchRoot,
    { behavior: state, ...{ "data-docs-section-search": "" } },
    props.renderInput ? props.renderInput(input, state.text, () => void state.query("")) : input,
    createElement(
      CommandEmpty,
      { className: props.emptyClass },
      sectionSearchMessage(state.status, state.text, {
        loading: props.loading ?? labels?.searchLoading,
        failure: props.failure ?? labels?.searchFailed,
        empty:
          props.empty ??
          (labels &&
            ((query) =>
              query.trim() ? fill(labels.searchNoResults, { query }) : labels.searchHint)),
      }),
    ),
    createElement(
      CommandList,
      { className: props.listClass },
      groups.map((group) => {
        const items = group.results.map((result) =>
          createElement(
            CommandItem,
            {
              key: result.value,
              value: result.value,
              label: result.label,
              onSelect: () => state.select(result.hit),
            },
            props.renderResult ? props.renderResult(result.hit, result, state.text) : result.label,
          ),
        )
        const key = group.results[0]!.value
        return group.label
          ? createElement(
              CommandGroup,
              { key },
              createElement(CommandGroupLabel, null, group.label),
              items,
            )
          : createElement(Fragment, { key }, items)
      }),
    ),
    props.renderFooter?.(state.text, () => void state.retry()),
  )
}

export { SearchDialog, type SearchDialogProps } from "./search-dialog.js"

export const Search: {
  Root: typeof SearchRoot
  Input: typeof CommandInput
  Results: typeof CommandList
  Item: typeof CommandItem
  Group: typeof CommandGroup
  GroupLabel: typeof CommandGroupLabel
  Empty: typeof SearchEmpty
  Status: typeof CommandStatus
  Dialog: typeof Dialog
  DialogContent: typeof DialogContent
  DialogTitle: typeof DialogTitle
  DialogClose: typeof DialogClose
  DialogBackdrop: typeof DialogBackdrop
  Trigger: typeof DialogTrigger
  Shortcut: typeof DialogShortcut
  Filters: "fieldset"
  Loading: typeof SearchLoading
  Error: typeof SearchError
  History: typeof SearchHistory
  Footer: "footer"
} = {
  Root: SearchRoot,
  Input: CommandInput,
  Results: CommandList,
  Item: CommandItem,
  Group: CommandGroup,
  GroupLabel: CommandGroupLabel,
  Empty: SearchEmpty,
  Status: CommandStatus,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogBackdrop,
  Trigger: DialogTrigger,
  Shortcut: DialogShortcut,
  Filters: "fieldset",
  Loading: SearchLoading,
  Error: SearchError,
  History: SearchHistory,
  Footer: "footer",
}
