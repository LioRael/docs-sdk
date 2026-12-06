import { clientOnly } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import {
  sectionSearchLabel,
  type SearchDialogSource,
  type SectionSearchOptions,
} from "@docs-sdk-dev/web/search-behavior"
import type { SectionSearchProps } from "./search-ui.js"

export type SearchDialogProps = Omit<SectionSearchProps, "search" | "navigate" | "inputId"> &
  SearchDialogSource & {
    basePath?: string
    closeLabel?: string
    initialOpen?: boolean
    locale?: string
    navigate?: SectionSearchOptions["navigate"]
  }

const ActiveSearchDialog = clientOnly(
  () => import("@docs-sdk-dev/solid/internal/search-dialog-client"),
  { lazy: true },
)

/** Compose the command search with a native Solid dialog and a host-owned search source. */
export function SearchDialog(props: SearchDialogProps) {
  return (
    <ActiveSearchDialog
      {...props}
      fallback={<Button disabled>{props.label ?? sectionSearchLabel}</Button>}
    />
  )
}
