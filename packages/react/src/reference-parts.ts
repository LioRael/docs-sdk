"use client"

import { createElement } from "react"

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
} = {
  Root: Popover,
  Trigger: (props) =>
    createElement(PopoverTrigger, {
      ...props,
      ...{ "data-docs-reference-trigger": "" },
    }),
  Content<Payload>(props: Parameters<typeof PopoverContent<Payload>>[0]) {
    return createElement(PopoverContent<Payload>, {
      ...props,
      ...{ "data-docs-reference-preview": "" },
    })
  },
  Close: PopoverClose,
  Inline,
}
export { createPopoverController as createReferencePreviewBehavior }
