import { defaults, tokenize } from "./highlight.ts"
export { highlightLine } from "./highlight.ts"

function palette(value: string | undefined) {
  return value === "ayu" || value === "github-high-contrast" ? value : "github"
}

export function editorCodeTokens(source: string, language: string, light?: string, dark?: string) {
  return tokenize(source, language, { ...defaults, light: palette(light), dark: palette(dark) })
}
