import { DocsError } from "./model.js"
import type { ThemeTokens } from "./theme.js"

export const palettes = {
  green: "#345344",
  slate: "#64748b",
  blue: "#2563eb",
  indigo: "#4f46e5",
  violet: "#9333ea",
  amber: "#d97706",
  rose: "#e11d48",
  teal: "#0d9488",
} as const

export type Palette = keyof typeof palettes

function channels(hex: string, field: string) {
  if (typeof hex !== "string" || !/^#[a-f\d]{6}$/i.test(hex))
    throw new DocsError("DOCS_SITE_INVALID", "site.theme." + field + ": expected #rrggbb", {
      field,
    })
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

const mix = (rgb: number[], target: number, amount: number) =>
  rgb.map((c) => Math.round(c + (target - c) * amount))
const hex = (rgb: number[]) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("")

function luminance(rgb: number[]) {
  return rgb.reduce((sum, channel, i) => {
    const c = channel / 255
    return (
      sum + [0.2126, 0.7152, 0.0722][i]! * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    )
  }, 0)
}

// Leave contrast headroom for selected rows and tinted surfaces.
function ink(rgb: number[], dark: boolean) {
  for (let step = 0; step <= 100; step++) {
    const candidate = mix(rgb, dark ? 255 : 0, step / 100)
    if (dark ? luminance(candidate) >= 0.48 : luminance(candidate) <= 0.094) return hex(candidate)
  }
  return dark ? "#ffffff" : "#000000"
}

export function paletteTokens({
  palette,
  accent,
  neutral,
}: {
  palette?: Palette
  accent?: string
  neutral?: string
}): ThemeTokens {
  if (palette !== undefined && !Object.hasOwn(palettes, palette))
    throw new DocsError("DOCS_SITE_INVALID", "site.theme.palette: unknown palette", {
      field: "palette",
    })
  const green = { light: palettes.green, dark: "#c5d9c8" }
  if (palette === "green" && accent === undefined && neutral === undefined) {
    return {
      colors: {
        canvas: { light: "#ffffff", dark: "#151715" },
        surface: { light: "#e7e9e5", dark: "#323632" },
        elevated: { light: "#f5f6f4", dark: "#202320" },
        text: { light: "#1d211e", dark: "#f4f6f3" },
        muted: { light: "#4d534e", dark: "#bec6be" },
        border: { light: "#d7dad5", dark: "#424842" },
        control: { light: "#737b73", dark: "#a1a9a1" },
        focus: green,
        accent: green,
        onAccent: { light: "#ffffff", dark: "#151715" },
      },
      code: {
        background: { light: "#edefea", dark: "#323632" },
        header: { light: "#edefea", dark: "#323632" },
        border: { light: "#edefea", dark: "#323632" },
      },
    }
  }
  const seed = accent !== undefined ? accent : palette && palettes[palette]
  const colors: NonNullable<ThemeTokens["colors"]> = {}
  if (seed !== undefined) {
    const rgb = channels(seed, "accent")
    colors.focus = colors.accent =
      palette === "green" && accent === undefined
        ? green
        : { light: ink(rgb, false), dark: ink(rgb, true) }
    colors.onAccent = { light: "#ffffff", dark: "#101010" }
  }
  if (neutral !== undefined || seed !== undefined) {
    const rgb = channels(neutral ?? seed!, "neutral")
    const tint = (light: number, dark: number, amount: number) => ({
      light: hex(mix(rgb, light, 1 - amount)),
      dark: hex(mix(rgb, dark, 1 - amount)),
    })
    colors.canvas = tint(255, 19, 0.012)
    colors.elevated = tint(250, 30, 0.036)
    colors.surface = tint(242, 45, 0.065)
    colors.control = tint(110, 166, 0.05)
    colors.border = tint(226, 62, 0.09)
    colors.text = tint(25, 250, 0.04)
    colors.muted = tint(75, 201, 0.08)
    const background = tint(244, 44, 0.055)
    return { colors, code: { background, border: background, header: background } }
  }
  return {}
}
