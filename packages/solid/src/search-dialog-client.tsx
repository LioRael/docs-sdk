import { createSignal, createUniqueId } from "solid-js"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"
import { searchDialogResults, sectionSearchLabel } from "@docs-sdk-dev/web/search-behavior"
import { SectionSearch } from "./search-ui.js"
import type { SearchDialogProps } from "./search-dialog.js"

export default function ActiveSearchDialog(props: SearchDialogProps) {
  const label = () => props.label ?? sectionSearchLabel
  const closeLabel = () => props.closeLabel ?? "Close search"
  const [open, setOpen] = createSignal(props.initialOpen ?? false)
  const inputId = createUniqueId()
  return (
    <div class="search">
      <Dialog open={open()} onOpenChange={setOpen}>
        <DialogTrigger shortcut={searchShortcut} aria-label={label()}>
          {label()}
          <DialogShortcut />
        </DialogTrigger>
        <DialogBackdrop class="ui-search-backdrop" />
        <DialogContent
          class="search-dialog ui-search-dialog"
          initialFocus={() => document.getElementById(inputId)}
        >
          <DialogTitle>{label()}</DialogTitle>
          <DialogClose class="ui-search-close" aria-label={closeLabel()}>
            {closeLabel()}
          </DialogClose>
          <SectionSearch
            initialQuery={props.initialQuery}
            events={props.events}
            placeholder={props.placeholder}
            empty={props.empty}
            loading={props.loading}
            failure={props.failure}
            inputRef={props.inputRef}
            listClass={props.listClass}
            emptyClass={props.emptyClass}
            groupLabel={props.groupLabel}
            renderInput={props.renderInput}
            renderResult={props.renderResult}
            renderFooter={props.renderFooter}
            label={label()}
            inputId={inputId}
            search={(text, signal) =>
              searchDialogResults(props, text, signal, { locale: props.locale })
            }
            navigate={(route) => {
              setOpen(false)
              if (props.navigate) props.navigate(route)
              else location.assign((props.basePath ?? "") + route)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
