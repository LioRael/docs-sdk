"use client"

import { createElement, type ReactNode } from "react"
import { createParts, type Parts } from "@ui-sdk/react/primitive"
import { copyPrimitive } from "@docs-sdk-dev/web/copy"

type CopyButtonPart = Parts<typeof copyPrimitive, { root: "button" }>["Root"]
export const CopyButton: CopyButtonPart = createParts(copyPrimitive, { root: "button" }).Root

export function CopyCode({ text, label = "Copy code", copied = "Copied", failed = "Copy failed" }: {
  text: string; label?: string; copied?: string; failed?: string
}): ReactNode {
  return createElement(CopyButton, {
    text, copied, failed, className: "copy",
    children: ({ status }) => status === "copied" ? copied : status === "failed" ? failed : label,
  })
}
