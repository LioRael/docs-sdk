import { createElement, Fragment, type ReactNode } from "react"

export function SearchTriggerText({ label }: { label: string }): ReactNode {
  return createElement(
    Fragment,
    null,
    createElement(
      "svg",
      {
        className: "search-icon",
        width: 16,
        height: 16,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        "aria-hidden": true,
      },
      createElement("circle", { cx: 11, cy: 11, r: 8 }),
      createElement("path", { d: "m21 21-4.35-4.35" }),
    ),
    createElement("span", { className: "search-label" }, label),
    createElement("span", { className: "search-label-wide" }, label),
  )
}
