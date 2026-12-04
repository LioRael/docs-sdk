import { createComponent } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"

type DialogProps = Parameters<typeof Dialog>[0]
export interface SurfaceDialogProps {
  title: string
  trigger: JSX.Element
  closeLabel: string
  open?: DialogProps["open"]
  onOpenChange?: DialogProps["onOpenChange"]
  children: JSX.Element
}

export default function SurfaceDialog(props: SurfaceDialogProps) {
  return createComponent(Dialog, {
    get open() {
      return props.open
    },
    onOpenChange: (open, details) => props.onOpenChange?.(open, details),
    get children() {
      return [
        createComponent(DialogTrigger, {
          get children() {
            return props.trigger
          },
        }),
        createComponent(DialogContent, {
          get children() {
            return [
              createComponent(DialogTitle, {
                get children() {
                  return props.title
                },
              }),
              createComponent(DialogClose, {
                get children() {
                  return props.closeLabel
                },
              }),
              props.children,
            ]
          },
        }),
      ]
    },
  })
}
