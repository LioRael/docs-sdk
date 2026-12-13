import type { TokenFact } from "./token-source.js"

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

// A token can contain arbitrary JSON. Only serialize recognized CSS primitives.
function length(value: unknown) {
  if (record(value) && typeof value.value === "number" && typeof value.unit === "string")
    value = value.value + value.unit
  if (value === 0) return "0"
  if (typeof value === "string" && /^-?(?:\d+|\d*\.\d+)(px|rem|em|%)$/.test(value)) return value
}

function color(value: unknown) {
  if (record(value)) {
    const { components, alpha = 1, colorSpace } = value
    if (typeof alpha !== "number" || !(alpha >= 0 && alpha <= 1)) return
    if (Array.isArray(components) && components.length === 3 && components.every(Number.isFinite)) {
      const channels = components.join(" ") + (alpha === 1 ? "" : " / " + alpha)
      switch (colorSpace) {
        case "srgb":
          if (alpha === 1 && components.every((n) => n >= 0 && n <= 1)) {
            const hex =
              "#" +
              components
                .map((n: number) =>
                  Math.round(n * 255)
                    .toString(16)
                    .padStart(2, "0"),
                )
                .join("")
            if (typeof value.hex === "string" && value.hex.toLowerCase() === hex) return value.hex
          }
          return "color(srgb " + channels + ")"
        case "display-p3":
        case "srgb-linear":
        case "a98-rgb":
        case "rec2020":
        case "prophoto-rgb":
          return "color(" + colorSpace + " " + channels + ")"
        case "oklch":
        case "oklab":
        case "lab":
        case "lch":
          return colorSpace + "(" + channels + ")"
      }
    }
    if (alpha !== 1) return
    value = value.hex
  }
  if (
    typeof value === "string" &&
    /^(?:#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})|[a-z]+|(?:rgb|hsl)a?\([0-9.%, /]+\)|oklch\([0-9.% /-]+\))$/i.test(
      value,
    )
  )
    return value
}

function font(value: unknown) {
  const families = Array.isArray(value) ? value : [value]
  if (
    families.length &&
    families.every((name) => typeof name === "string" && /^[\p{L}\p{N} _-]+$/u.test(name))
  )
    return families.join(", ")
}

function shadow(value: unknown) {
  if (!record(value)) return
  const { offsetX, offsetY, blur, spread = 0 } = value
  const parts = [length(offsetX), length(offsetY), length(blur), length(spread), color(value.color)]
  if (parts.every(Boolean)) return (value.inset === true ? "inset " : "") + parts.join(" ")
}

export function tokenStyle({ type, resolved }: TokenFact) {
  switch (type) {
    case "color":
      return color(resolved)
    case "dimension":
    case "spacing":
    case "radius":
    case "fontSize":
      return length(resolved)
    case "number":
    case "fontWeight":
      return typeof resolved === "number" ? String(resolved) : undefined
    case "fontFamily":
      return font(resolved)
    case "typography": {
      if (!record(resolved)) return
      const family = font(resolved.fontFamily),
        size = length(resolved.fontSize)
      if (
        family &&
        size &&
        typeof resolved.fontWeight === "number" &&
        typeof resolved.lineHeight === "number"
      )
        return resolved.fontWeight + " " + size + "/" + resolved.lineHeight + " " + family
      return
    }
    case "shadow": {
      const shadows = (Array.isArray(resolved) ? resolved : [resolved]).map(shadow)
      if (shadows.every(Boolean)) return shadows.join(", ")
      return
    }
    case "border": {
      if (!record(resolved)) return
      const width = length(resolved.width),
        tone = color(resolved.color)
      if (
        width &&
        tone &&
        typeof resolved.style === "string" &&
        /^(solid|dashed|dotted|double)$/.test(resolved.style)
      )
        return [width, resolved.style, tone].join(" ")
      return
    }
  }
}

export function tokenSample(token: TokenFact, css: string) {
  let style: string,
    text = ""
  switch (token.type) {
    case "color":
      style = "background:" + css
      break
    case "border":
      style = "border:" + css
      break
    case "shadow":
      style = "background:white;box-shadow:" + css
      break
    case "fontFamily":
    case "typography":
    case "fontWeight":
    case "fontSize": {
      const property =
        token.type === "typography"
          ? "font"
          : token.type.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase())
      style = "background:white;color:#171717;" + property + ":" + css
      text = "Aa"
      break
    }
    case "radius":
    case "spacing":
    case "dimension":
      style =
        "background:#687789;" +
        (/radius/i.test(token.type + token.path) ? "border-radius:" : "width:") +
        css
      break
    default:
      return
  }
  const width = token.type === "color" ? 56 : 104
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="52"><foreignObject width="${width}" height="52"><div xmlns="http://www.w3.org/1999/xhtml" style="padding:8px"><div style="box-sizing:border-box;max-width:88px;height:36px;display:grid;place-items:center;overflow:hidden;border-radius:5px;outline:1px solid #80808055;${style}">${text}</div></div></foreignObject></svg>`
}
