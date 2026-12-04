"use client"

import {
  createContext,
  createElement,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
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
import {
  createSearchStore,
  groupSectionSearchResults,
  searchHighlightParts,
  sectionSearchLabel,
  sectionSearchMessage,
  sectionSearchResults,
  type SearchBehaviorOptions,
  type SearchSnapshot,
  type SectionSearchHit,
  type SectionSearchOptions,
  type SectionSearchResult,
  type SectionSearchSlots,
} from "@docs-sdk-dev/web/search-behavior"
import { Toggle } from "@ui-sdk/react/toggle"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import type { RuntimeSearchOptions } from "@docs-sdk-dev/web/runtime"
import { fill } from "@docs-sdk-dev/web/labels-runtime"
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
        search: (text, request) => latest.current.search(text, request),
        select: (hit) => latest.current.select?.(hit),
      }),
    [initialQuery, historyLimit],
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
        if (!details.canceled) void behavior.query(text)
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
    { behavior: state },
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

type SearchDialogSearch = (
  text: string,
  signal: AbortSignal,
  options?: Pick<RuntimeSearchOptions, "locale" | "product">,
) => Promise<readonly SectionSearchHit[]>

type SearchDialogBackend =
  | { endpoint: string; search?: SearchDialogSearch }
  | { endpoint?: string; search: SearchDialogSearch }

export type SearchDialogProps = Omit<SectionSearchProps, "search" | "navigate" | "inputId"> &
  SearchDialogBackend & {
    basePath?: string
    closeLabel?: string
    locale?: string
    navigate?: SectionSearchOptions["navigate"]
  }

export function SearchDialog({
  endpoint,
  search,
  navigate,
  basePath = "",
  label: suppliedLabel,
  closeLabel: suppliedCloseLabel,
  locale: suppliedLocale,
  ...section
}: SearchDialogProps): ReactNode {
  const theme = useThemeControls()
  const label = suppliedLabel ?? theme?.labels.searchDocumentation ?? sectionSearchLabel
  const closeLabel = suppliedCloseLabel ?? theme?.labels.closeSearch ?? "Close search"
  const locale = suppliedLocale ?? theme?.locale
  const inputId = useId()
  const [open, setOpen] = useState(false)
  const product = theme?.product
  const [productOnly, setProductOnly] = useState(true)
  const limitToProduct = useRef(true)
  return createElement(
    "div",
    { className: "search" },
    createElement(
      Dialog,
      { open, onOpenChange: setOpen },
      createElement(
        DialogTrigger,
        { shortcut: searchShortcut, "aria-label": label },
        createElement(
          "svg",
          {
            className: "search-icon",
            width: 16,
            height: 16,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 2,
            strokeLinecap: "round",
            "aria-hidden": true,
          },
          createElement("circle", { cx: 11, cy: 11, r: 8 }),
          createElement("path", { d: "m21 21-4.35-4.35" }),
        ),
        createElement("span", { className: "search-label" }, label),
        createElement("span", { className: "search-label-wide" }, label),
        createElement(DialogShortcut),
      ),
      createElement(DialogBackdrop, { className: "ui-search-backdrop" }),
      createElement(
        DialogContent,
        {
          className: "search-dialog ui-search-dialog",
          initialFocus: () => document.getElementById(inputId),
        },
        createElement(DialogTitle, null, label),
        createElement(
          DialogClose,
          { className: "ui-search-close", "aria-label": closeLabel },
          createElement(
            "svg",
            {
              width: 20,
              height: 20,
              viewBox: "0 0 24 24",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: 2,
              "aria-hidden": true,
            },
            createElement("path", { d: "m6 6 12 12M18 6 6 18" }),
          ),
        ),
        createElement(SectionSearch, {
          ...section,
          label,
          inputId,
          renderResult:
            section.renderResult ??
            ((hit, result, query) => renderDialogSearchResult(hit, result, query, locale)),
          search: async (text, signal) => {
            const activeProduct = limitToProduct.current ? product?.id : undefined
            if (search) return search(text, signal, { locale, product: activeProduct })
            const query = new URL(endpoint!, location.href)
            query.searchParams.set("q", text)
            if (locale) query.searchParams.set("locale", locale)
            if (activeProduct) query.searchParams.set("product", activeProduct)
            else if (product) query.searchParams.delete("product")
            const response = await fetch(query, { signal })
            if (!response.ok) throw new Error("Search request failed.")
            return response.json() as Promise<readonly SectionSearchHit[]>
          },
          renderFooter: product
            ? (text, refresh) =>
                createElement(
                  Fragment,
                  null,
                  createElement(
                    "div",
                    { className: "search-filters" },
                    createElement(
                      Toggle,
                      {
                        className: "docs-search-product",
                        pressed: productOnly,
                        onPressedChange(pressed) {
                          limitToProduct.current = pressed
                          setProductOnly(pressed)
                          refresh()
                        },
                      },
                      product.title,
                    ),
                  ),
                  section.renderFooter?.(text, refresh),
                )
            : section.renderFooter,
          navigate: (route) => {
            setOpen(false)
            if (navigate) navigate(route)
            else location.assign(basePath + route)
          },
        }),
      ),
    ),
  )
}

function renderDialogSearchResult(
  hit: SectionSearchHit,
  result: SectionSearchResult,
  query: string,
  locale?: string,
) {
  const mark = (value: string) =>
    searchHighlightParts(value, query, locale).map((part) =>
      typeof part === "string" ? part : createElement("mark", { key: part.start }, part.mark),
    )
  return createElement(
    "span",
    { "data-search": "result" },
    createElement(
      "span",
      { "data-search": "title" },
      mark(hit.title),
      result.section &&
        createElement("span", { "data-search": "section" }, " › ", mark(result.section)),
    ),
    hit.snippet && createElement("span", { "data-search": "snippet" }, " — ", mark(hit.snippet)),
  )
}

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
