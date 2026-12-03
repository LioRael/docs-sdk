"use client"

import { createElement, type ReactNode } from "react"
import { createParts, type Parts } from "@ui-sdk/react/primitive"
import { copyFeedback, copyIcon, copyPrimitive } from "@docs-sdk-dev/web/copy"

type CopyButtonPart = Parts<typeof copyPrimitive, { root: "button" }>["Root"]
export const CopyButton: CopyButtonPart = createParts(copyPrimitive, { root: "button" }).Root

export function CopyCode({
  text,
  label = "Copy code",
  copied = "Copied",
  failed = "Copy failed",
  icon = false,
}: {
  text: string
  label?: string
  copied?: string
  failed?: string
  icon?: boolean
}): ReactNode {
  return createElement(CopyButton, {
    text,
    copied,
    failed,
    className: icon ? "copy copy-icon" : "copy",
    render: (props, { status }) => {
      const feedback = copyFeedback(status, label, copied, failed)
      return createElement(
        "button",
        { ...props, "aria-label": icon ? feedback : undefined },
        icon
          ? createElement(
              "svg",
              {
                "aria-hidden": true,
                width: 14,
                height: 14,
                viewBox: copyIcon.viewBox,
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 2,
                strokeLinecap: "round",
                strokeLinejoin: "round",
              },
              status === "copied"
                ? createElement("path", { d: copyIcon.confirm })
                : [
                    createElement("rect", { key: "front", ...copyIcon.front }),
                    createElement("path", { key: "back", d: copyIcon.outline }),
                  ],
            )
          : feedback,
      )
    },
  })
}
