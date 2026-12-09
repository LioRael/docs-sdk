"use client"

import { createElement, useId, type ReactNode } from "react"
import { createParts, type Parts } from "@ui-sdk/react/primitive"
import { copyFeedback, copyIcon, copyPrimitive, playCopyIconHover } from "@docs-sdk-dev/web/copy"

type CopyButtonPart = Parts<typeof copyPrimitive, { root: "button" }>["Root"]
export const CopyButton: CopyButtonPart = createParts(copyPrimitive, { root: "button" }).Root

export function CopyCode({
  text,
  label = "Copy code",
  copied = "Copied",
  failed = "Copy failed",
  icon = false,
  write,
}: {
  text: string
  label?: string
  copied?: string
  failed?: string
  icon?: boolean
  write?(text: string): Promise<void>
}): ReactNode {
  const maskId = `copy-front-${useId()}`
  const glyph = copyIcon.motion
  return createElement(CopyButton, {
    text,
    copied,
    failed,
    write,
    className: icon ? "copy copy-icon" : "copy",
    render: (props, { status }) => {
      const feedback = copyFeedback(status, label, copied, failed)
      return createElement(
        "button",
        {
          ...props,
          "aria-label": icon ? feedback : undefined,
          onPointerEnter: icon ? playCopyIconHover : undefined,
        },
        icon
          ? createElement(
              "svg",
              {
                "aria-hidden": true,
                className: "copy-glyph",
                width: 14,
                height: 14,
                viewBox: copyIcon.viewBox,
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 2,
                strokeLinecap: "round",
                strokeLinejoin: "round",
              },
              createElement(
                "defs",
                null,
                createElement(
                  "mask",
                  { id: maskId, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 24, height: 24 },
                  createElement("rect", { width: 24, height: 24, fill: "white", stroke: "none" }),
                  createElement("path", {
                    className: "copy-glyph-front",
                    d: glyph.front,
                    fill: "black",
                    stroke: "black",
                  }),
                ),
              ),
              createElement(
                "g",
                { className: "copy-glyph-idle" },
                createElement(
                  "g",
                  { mask: `url(#${maskId})` },
                  createElement("path", { className: "copy-glyph-back", d: glyph.back }),
                ),
                createElement("path", { className: "copy-glyph-front", d: glyph.front }),
              ),
              createElement("path", { className: "copy-glyph-confirm", d: glyph.confirm }),
            )
          : feedback,
      )
    },
  })
}
