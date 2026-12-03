"use client"

import { createElement, type ReactNode } from "react"
import { createParts, type Parts } from "@ui-sdk/react/primitive"
import { copyPrimitive } from "@docs-sdk-dev/web/copy"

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
      const feedback = status === "copied" ? copied : status === "failed" ? failed : label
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
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 2,
                strokeLinecap: "round",
                strokeLinejoin: "round",
              },
              status === "copied"
                ? createElement("path", { d: "m20 6-11 11-5-5" })
                : [
                    createElement("rect", {
                      key: "front",
                      x: 8,
                      y: 8,
                      width: 12,
                      height: 12,
                      rx: 2,
                    }),
                    createElement("path", {
                      key: "back",
                      d: "M16 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2",
                    }),
                  ],
            )
          : feedback,
      )
    },
  })
}
