"use client"

import { createElement as el, useEffect, useState, type ReactNode } from "react"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
  PopoverClose,
} from "@ui-sdk/react/popover"
import type { SharePageProps } from "@docs-sdk-dev/web/internal/share-page"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import { CopyButton } from "./copy.js"

export function SharePageButton(props: SharePageProps): ReactNode {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  if (!ready)
    return el(
      "button",
      {
        type: "button",
        hidden: true,
        className: props.className,
        "data-docs-share-page": props.url,
        "data-copy-link": props.copyLink,
        "data-close": props.close,
      },
      props.label,
    )
  return el(
    Popover,
    null,
    el(
      PopoverTrigger,
      { className: props.className },
      el(
        "svg",
        {
          width: 16,
          height: 16,
          viewBox: "0 0 16 16",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.4,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        el("path", {
          d: "M8 10V1.5m-3 3 3-3 3 3M5 7H3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-2",
        }),
      ),
      el("span", null, props.label),
    ),
    el(
      PopoverContent,
      {
        className: "docs-page-share",
        align: "start",
        sideOffset: 6,
        collisionPadding: 8,
        initialFocus: "[data-copy-status]",
      },
      el(
        "div",
        null,
        el(PopoverTitle, null, props.label),
        el(PopoverClose, { "aria-label": props.close }, "×"),
      ),
      el(
        "div",
        null,
        el("span", { dir: "ltr", title: props.url }, props.url),
        el(CopyButton, {
          text: props.url,
          copied: props.copied,
          failed: props.failed,
          render: (button, state) =>
            el(
              "button",
              button,
              copyFeedback(state.status, props.copyLink, props.copied, props.failed),
            ),
        }),
      ),
    ),
  )
}
