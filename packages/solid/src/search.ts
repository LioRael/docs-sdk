import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandStatus,
} from "@ui-sdk/solid/command"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"
import { createComponent, createContext, merge, omit, useContext } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { shouldSearch } from "@docs-sdk-dev/web/internal/search-input"
import type { createSearchBehavior } from "./search-behavior.js"
export { createRuntimeSearchBehavior, createSearchBehavior } from "./search-behavior.js"
export { SectionSearch, type SectionSearchProps } from "./search-ui.js"
export { SearchDialog, type SearchDialogProps } from "@docs-sdk-dev/solid/search-dialog"
export {
  createSearchStore,
  type SearchBehaviorOptions,
  type SearchSnapshot,
} from "@docs-sdk-dev/web/search-behavior"

type SearchSurface = Pick<
  ReturnType<typeof createSearchBehavior>,
  "text" | "status" | "history" | "query" | "clearHistory"
>
const SearchContext = createContext<{ behavior?: SearchSurface }>({})
const Filters = dynamic(() => "fieldset" as const),
  Output = dynamic(() => "output" as const),
  Footer = dynamic(() => "footer" as const)

function SearchRoot(props: Parameters<typeof Command>[0] & { behavior?: SearchSurface }) {
  const forwarded = omit(props, "behavior")
  return createComponent(SearchContext, {
    get value() {
      return {
        get behavior() {
          return props.behavior
        },
      }
    },
    get children() {
      return createComponent(
        Command,
        merge(forwarded, {
          get filter() {
            return props.filter ?? (props.behavior ? false : undefined)
          },
          get query() {
            return props.behavior?.text() ?? props.query
          },
          get status() {
            if (!props.behavior) return props.status
            const status = props.behavior.status()
            return status === "loading" || status === "error" ? status : ("idle" as const)
          },
          onQueryChange(text, details) {
            props.onQueryChange?.(text, details)
            if (shouldSearch(text, details)) void props.behavior?.query(text)
          },
        } satisfies Partial<Parameters<typeof Command>[0]>),
      )
    },
  })
}

function SearchLoading(props: JSX.IntrinsicElements["output"]) {
  const context = useContext(SearchContext)
  return () =>
    !context.behavior || context.behavior.status() === "loading" ? Output(props) : undefined
}

function SearchError(props: Parameters<typeof CommandStatus>[0]) {
  const context = useContext(SearchContext)
  return () =>
    context.behavior?.status() === "error" ? createComponent(CommandStatus, props) : undefined
}

function SearchEmpty(props: Parameters<typeof CommandEmpty>[0]) {
  const context = useContext(SearchContext)
  return () => {
    const status = context.behavior?.status()
    return status === "loading" || status === "error"
      ? undefined
      : createComponent(CommandEmpty, props)
  }
}

function SearchHistory(props: {
  children(state: Pick<SearchSurface, "history" | "query" | "clearHistory">): JSX.Element
}) {
  const context = useContext(SearchContext)
  return () => (context.behavior?.history().length ? props.children(context.behavior) : undefined)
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
  Filters: typeof Filters
  Loading: typeof SearchLoading
  Error: typeof SearchError
  History: typeof SearchHistory
  Footer: typeof Footer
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
  Filters,
  Loading: SearchLoading,
  Error: SearchError,
  History: SearchHistory,
  Footer,
}
