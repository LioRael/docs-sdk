import type { ThemeTokens } from "@docs-sdk-dev/core/theme"

export {
  isSketchIconName,
  sketchIconDrawings,
  sketchIconPaths,
  sketchIconSvg,
  sketchIconUrl,
  type SketchIconName,
} from "./sketch-icons.js"

/** The id of the SVG filter that roughens stroked chrome icons. Sketch CSS refers to it with `url(#…)`. */
export const sketchFilterId = "docs-sketch-rough"

/**
 * Hidden SVG filter definitions the Sketch stylesheet needs. The roughen filter displaces stroked icons by a small
 * amount of turbulence so vector glyphs read as drawn by hand.
 */
export const sketchFilterMarkup = `<svg aria-hidden="true" width="0" height="0" focusable="false" style="position:absolute;inline-size:0;block-size:0;overflow:hidden" data-docs-sketch-defs=""><filter id="${sketchFilterId}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="1.4" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`

/**
 * Writing hands for headings. The stylesheet ships Caveat for Latin text; Kaiti gives Chinese headings a brush feel.
 */
const hand =
  'DocsCaveat,Caveat,Kalam,"Bradley Hand","Noteworthy","Segoe Print","Chalkboard SE","LXGW WenKai","Kaiti SC",STKaiti,KaiTi,cursive'

/**
 * Cotton paper in light mode and warm charcoal in dark mode, with the pastel inks of the icon set as accents.
 * Body text keeps the Islands sans serif so long pages stay easy to read.
 */
export const sketchTokens: ThemeTokens = {
  colors: {
    canvas: { light: "#f4efe4", dark: "#1c1a17" },
    surface: { light: "#ebe4d5", dark: "#2a2622" },
    elevated: { light: "#fffcf5", dark: "#23201c" },
    text: { light: "#2b2620", dark: "#ede6da" },
    muted: { light: "#665e53", dark: "#b3aa9c" },
    border: { light: "#cfc4b0", dark: "#4a443c" },
    focus: { light: "#2b44c4", dark: "#9fb2ff" },
    success: { light: "#215c33", dark: "#a5dcae" },
    warning: { light: "#8a5408", dark: "#f2cd78" },
    danger: { light: "#b23b24", dark: "#ffab97" },
    info: { light: "#2b44c4", dark: "#9fb2ff" },
    control: { light: "#958b7b", dark: "#8a8174" },
    accent: { light: "#2b44c4", dark: "#9fb2ff" },
    onAccent: { light: "#fffcf5", dark: "#141a33" },
  },
  typography: {
    heading: hand,
    titleSize: "clamp(44px,4.4vw,56px)",
    titleTracking: "0em",
    sectionSize: "33px",
    heading3Size: "25px",
    brandSize: "29px",
  },
  shape: { panelRadius: "16px", dividerWidth: "1.5px" },
  code: {
    background: { light: "#efe8da", dark: "#26231f" },
    border: { light: "#d8ccb6", dark: "#3d3832" },
    header: { light: "#f4efe4", dark: "#1c1a17" },
  },
}
