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
import { dynamic } from "@solidjs/web"
export { createSearchBehavior } from "./search-behavior.js"
export { SectionSearch, type SectionSearchProps } from "./search-ui.js"

const Filters = dynamic(() => "fieldset" as const),
  Loading = dynamic(() => "output" as const),
  Footer = dynamic(() => "footer" as const)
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
  Filters: typeof Filters
  Loading: typeof Loading
  Footer: typeof Footer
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
  Filters,
  Loading,
  Footer,
}
