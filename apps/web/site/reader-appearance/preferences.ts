export const key = "docs-sdk:official-reader-appearance:v1"
export const defaultSelectorStyle = "separate"
export const settingsIconPath = "M3 5h5m3 0h6M3 10h9m3 0h2M3 15h3m3 0h8M8 3v4m4 1v4m-6 1v4"

export const attrs = [
  "data-docs-header",
  "data-docs-footer",
  "data-docs-mobile-footer",
  "data-docs-selector-style",
  "data-docs-footer-agent-resources",
  "data-docs-sections",
  "data-docs-appearance-placement",
] as const
export type Choices = {
  theme?: "islands" | "uisdk"
  pageHeader?: boolean
  footer?: boolean
  group?: boolean
  sections?: "horizontal" | "vertical"
}
export function read(storage: Storage, key: string): Choices {
  try {
    const stored: unknown = JSON.parse(storage.getItem(key) ?? "null")
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const value = stored as Record<string, unknown>
    return {
      theme: value.theme === "islands" || value.theme === "uisdk" ? value.theme : undefined,
      pageHeader: typeof value.pageHeader === "boolean" ? value.pageHeader : undefined,
      footer: typeof value.footer === "boolean" ? value.footer : undefined,
      group: typeof value.group === "boolean" ? value.group : undefined,
      sections:
        value.sections === "horizontal" || value.sections === "vertical"
          ? value.sections
          : undefined,
    }
  } catch {
    return {}
  }
}

export function needsChrome(value: Choices) {
  return (
    value.pageHeader !== undefined ||
    value.footer !== undefined ||
    value.group ||
    value.sections === "vertical"
  )
}

// The parser and the interactive controls must apply the same layout. Keep the
// original attributes so Reset can recover the site's defaults after a reload.
export function applyLayout(
  root: HTMLElement,
  names: readonly string[],
  initial: readonly (string | null)[],
  value: Choices,
) {
  const set = (index: number, next: string | null) => {
    const name = names[index]!
    if (root.getAttribute(name) === next) return
    if (next === null) root.removeAttribute(name)
    else root.setAttribute(name, next)
  }
  set(
    0,
    value.pageHeader === undefined
      ? initial[0]!
      : value.pageHeader
        ? "top"
        : initial[0] === "top"
          ? "sidebar"
          : initial[0]!,
  )
  for (const index of [1, 2])
    set(index, value.footer === undefined ? initial[index]! : value.footer ? "fixed" : "hidden")
  set(3, value.group === undefined ? initial[3]! : value.group ? "group" : "separate")
  set(4, value.footer ? "on" : initial[4]!)
  set(5, value.sections ?? initial[5]!)
  set(6, value.footer ? "outline" : initial[6]!)
}
