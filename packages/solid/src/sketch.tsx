import type { JSX } from "@solidjs/web"
import { staticRegion } from "@docs-sdk-dev/web/theme"
import {
  isSketchIconName,
  sketchFilterMarkup,
  sketchIconPaths,
  sketchTokens,
  type SketchIconName,
} from "@docs-sdk-dev/web/sketch"
import type { SolidDocsTheme } from "./theme.js"

export { sketchTokens, type SketchIconName } from "@docs-sdk-dev/web/sketch"

export interface SketchThemeOptions {
  /**
   * Icons for navigation names the set lacks, or replacements for its own. Return markup for a 24-unit box that
   * paints with `currentColor`.
   */
  icons?: Readonly<Record<string, () => JSX.Element>>
}

/** One hand-drawn icon from the Sketch set, painted with the current text color. */
export function SketchIcon(props: { name: SketchIconName; size?: number | string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={props.size ?? "1em"}
      height={props.size ?? "1em"}
      fill="currentColor"
      aria-hidden="true"
      data-docs-sketch-icon={props.name}
    >
      {sketchIconPaths(props.name).map((d) => (
        <path d={d} />
      ))}
    </svg>
  )
}

/**
 * A hand-drawn layer for the Islands theme: cotton paper in light mode, warm charcoal in dark mode, writing-hand
 * headings, wobbling panel edges and pastel icons. Compose it into a project theme and import its stylesheet:
 * `defineTheme({ extends: sketchTheme() })` with `import "@docs-sdk-dev/solid/sketch.css"`.
 */
export function sketchTheme(options: SketchThemeOptions = {}): SolidDocsTheme {
  return {
    tokens: sketchTokens,
    Header: staticRegion((props) => (
      <>
        {/* The roughen filter that the stylesheet applies to stroked chrome icons. */}
        <div style={{ display: "contents" }} innerHTML={sketchFilterMarkup} />
        {props.children}
      </>
    )),
    NavigationIcon: (props) => (
      <>
        {options.icons?.[props.name]?.() ??
          (isSketchIconName(props.name) ? <SketchIcon name={props.name} /> : null)}
      </>
    ),
  }
}
