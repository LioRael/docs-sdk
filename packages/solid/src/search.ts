import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/solid/command"
import { Dialog, DialogContent, DialogShortcut, DialogTrigger } from "@ui-sdk/solid/dialog"
import { dynamic } from "@solidjs/web"
export { createSearchBehavior } from "./search-behavior.js"
export { SectionSearch } from "./search-ui.js"

const Filters = dynamic(() => "fieldset" as const),
  Loading = dynamic(() => "output" as const),
  Footer = dynamic(() => "footer" as const)
export const Search: {
  Root: typeof Command
  Input: typeof CommandInput
  Results: typeof CommandList
  Item: typeof CommandItem
  Empty: typeof CommandEmpty
  Dialog: typeof Dialog
  DialogContent: typeof DialogContent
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
  Empty: CommandEmpty,
  Dialog,
  DialogContent,
  Trigger: DialogTrigger,
  Shortcut: DialogShortcut,
  Filters,
  Loading,
  Footer,
}
