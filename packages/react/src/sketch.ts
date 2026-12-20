import { createElement, Fragment, type ReactNode } from "react"
import {
  isSketchIconName,
  sketchFilterMarkup,
  sketchIconPaths,
  sketchTokens,
  type SketchIconName,
} from "@docs-sdk-dev/web/sketch"
import type { ReactDocsTheme, ThemeRegionProps } from "./theme.js"

export { sketchTokens, type SketchIconName } from "@docs-sdk-dev/web/sketch"

export interface SketchThemeOptions {
  /**
   * Icons for navigation names the set lacks, or replacements for its own. Return markup for a 24-unit box that
   * paints with `currentColor`.
   */
  icons?: Readonly<Record<string, () => ReactNode>>
}

/** One hand-drawn icon from the Sketch set, painted with the current text color. */
export function SketchIcon({
  name,
  size = "1em",
}: {
  name: SketchIconName
  size?: number | string
}) {
  return createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "currentColor",
      "aria-hidden": "true",
      "data-docs-sketch-icon": name,
    },
    ...sketchIconPaths(name).map((d, index) => createElement("path", { key: index, d })),
  )
}

/**
 * The hand-drawn layer for the Islands theme, with the same markup and stylesheet as the Solid layer:
 * `defineTheme({ extends: sketchTheme() })` with `import "@docs-sdk-dev/react/sketch.css"`. Hosts that write their own
 * token stylesheet pass `sketchTokens` to `resolveTheme`.
 */
export function sketchTheme(options: SketchThemeOptions = {}): ReactDocsTheme {
  return {
    tokens: sketchTokens,
    Header: (props: ThemeRegionProps): ReactNode =>
      createElement(
        Fragment,
        null,
        // The roughen filter that the stylesheet applies to stroked chrome icons.
        createElement("div", {
          style: { display: "contents" },
          dangerouslySetInnerHTML: { __html: sketchFilterMarkup },
        }),
        props.children,
      ),
    NavigationIcon: ({ name }) =>
      options.icons?.[name]?.() ??
      (isSketchIconName(name) ? createElement(SketchIcon, { name }) : null),
  }
}
