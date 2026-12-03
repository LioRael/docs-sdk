"use client"

import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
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
  type SectionSearchHit,
  type SectionSearchOptions,
  type SectionSearchResult,
  type SectionSearchSlots,
} from "@docs-sdk-dev/web/search-behavior"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"

export type SectionSearchProps = SectionSearchOptions & SectionSearchSlots<ReactNode, string>

export function SectionSearch(props: SectionSearchProps): ReactNode {
  const { search, navigate, initialQuery } = props
  const actions = useRef({ search, navigate })
  useEffect(() => {
    actions.current = { search, navigate }
  }, [search, navigate])
  const store = useMemo(
    () =>
      createSearchStore<SectionSearchHit>({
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

  const label = props.label ?? sectionSearchLabel
  const inputRef = useCallback(
    (element: HTMLElement | null) => {
      if (element instanceof HTMLInputElement) props.inputRef?.(element)
    },
    [props.inputRef],
  )
  const input = createElement(CommandInput, {
    id: props.inputId,
    "aria-label": label,
    placeholder: props.placeholder ?? label,
    ref: props.inputRef && inputRef,
  })
  const groups = useMemo(
    () => groupSectionSearchResults(sectionSearchResults(state.results), props.groupLabel),
    [state.results, props.groupLabel],
  )
  return createElement(
    Command,
    {
      filter: false,
      status: state.status === "loading" || state.status === "error" ? state.status : "idle",
      query: state.text,
      onQueryChange: store.query,
    },
    props.renderInput ? props.renderInput(input, state.text, () => void store.query("")) : input,
    createElement(
      CommandEmpty,
      { className: props.emptyClass },
      sectionSearchMessage(state.status, state.text, props),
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
              onSelect: () => store.select(result.hit),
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
    props.renderFooter?.(state.text, () => void store.query(store.snapshot().text)),
  )
}

export interface SearchDialogProps extends Omit<
  SectionSearchProps,
  "search" | "navigate" | "inputId"
> {
  endpoint: string
  basePath?: string
  closeLabel?: string
  locale?: string
}

export function SearchDialog({
  endpoint,
  basePath = "",
  label = sectionSearchLabel,
  closeLabel = "Close search",
  locale,
  ...section
}: SearchDialogProps): ReactNode {
  const inputId = useId()
  const [open, setOpen] = useState(false)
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
          async search(text, signal) {
            const query = new URL(endpoint, location.href)
            query.searchParams.set("q", text)
            const response = await fetch(query, { signal })
            if (!response.ok) throw new Error("Search request failed.")
            return response.json() as Promise<readonly SectionSearchHit[]>
          },
          navigate: (route) => {
            setOpen(false)
            location.assign(basePath + route)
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
  Root: typeof Command
  Input: typeof CommandInput
  Results: typeof CommandList
  Item: typeof CommandItem
  Group: typeof CommandGroup
  GroupLabel: typeof CommandGroupLabel
  Empty: typeof CommandEmpty
  Status: typeof CommandStatus
  Dialog: typeof Dialog
  DialogContent: typeof DialogContent
  DialogTitle: typeof DialogTitle
  DialogClose: typeof DialogClose
  DialogBackdrop: typeof DialogBackdrop
  Trigger: typeof DialogTrigger
  Shortcut: typeof DialogShortcut
  Filters: "fieldset"
  Loading: "output"
  Footer: "footer"
} = {
  Root: Command,
  Input: CommandInput,
  Results: CommandList,
  Item: CommandItem,
  Group: CommandGroup,
  GroupLabel: CommandGroupLabel,
  Empty: CommandEmpty,
  Status: CommandStatus,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogBackdrop,
  Trigger: DialogTrigger,
  Shortcut: DialogShortcut,
  Filters: "fieldset",
  Loading: "output",
  Footer: "footer",
}
