import { createElement } from "react"
import { dimensionIconPaths } from "@docs-sdk-dev/web/dimension"

export function DimensionLabel({ label, integration }: { label: string; integration?: boolean }) {
  return createElement(
    "span",
    { className: "islands-dimension-label", "aria-hidden": true },
    createElement(
      "svg",
      {
        width: 14,
        height: 14,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.7,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      },
      createElement("path", {
        d: integration ? dimensionIconPaths.integration : dimensionIconPaths.preference,
      }),
    ),
    label,
  )
}
