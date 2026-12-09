import { createComponent, merge } from "solid-js"
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  createDialogController,
} from "@ui-sdk/solid/dialog"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverClose,
  createPopoverController,
} from "@ui-sdk/solid/popover"
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemLabel,
  TreeItemIndicator,
  createTreeController,
} from "@ui-sdk/solid/tree"

import { ZoomImage } from "./media-zoom.js"

export const FileTree = {
  Root: Tree,
  Node: TreeItem,
  Label: TreeItemLabel,
  Indicator: TreeItemIndicator,
  Children: TreeGroup,
}
export {
  createTreeController as createFileTreeBehavior,
  createDialogController as createMediaZoomBehavior,
  createPopoverController as createReferencePreviewBehavior,
}
export const MediaZoom: {
  Image: typeof ZoomImage
  Root: typeof Dialog
  Trigger: typeof DialogTrigger
  Preview: typeof DialogContent
  Title: typeof DialogTitle
  Close: typeof DialogClose
} = {
  Image: ZoomImage,
  Root: Dialog,
  Trigger: DialogTrigger,
  Preview: DialogContent,
  Title: DialogTitle,
  Close: DialogClose,
}
export const ReferencePreview: {
  Root: typeof Popover
  Trigger: typeof PopoverTrigger
  Content: typeof PopoverContent
  Close: typeof PopoverClose
} = {
  Root: Popover,
  Trigger: (props) =>
    createComponent(
      PopoverTrigger,
      merge(props, {
        "data-docs-reference-trigger": "",
      }),
    ),
  Content<Payload>(props: Parameters<typeof PopoverContent<Payload>>[0]) {
    return createComponent(
      PopoverContent<Payload>,
      merge(props, {
        "data-docs-reference-preview": "",
      }),
    )
  },
  Close: PopoverClose,
}
