"use client"

import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverClose,
  createPopoverController,
} from "@ui-sdk/react/popover"

import { ReferencePreview as Inline } from "./reference.js"

export const ReferencePreview: {
  Root: typeof Popover
  Trigger: typeof PopoverTrigger
  Content: typeof PopoverContent
  Close: typeof PopoverClose
  Inline: typeof Inline
} = { Root: Popover, Trigger: PopoverTrigger, Content: PopoverContent, Close: PopoverClose, Inline }
export { createPopoverController as createReferencePreviewBehavior }
