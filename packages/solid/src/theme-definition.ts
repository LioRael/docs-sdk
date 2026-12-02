import type { SolidDocsTheme } from "./theme.js"
import { mergeRenderers } from "./renderers.js"
export { defineRenderers, defineThemeProfile } from "./renderers.js"
export type { SolidDocsTheme } from "./theme.js"

/** Extend only the layouts or region components that change. */
export function defineTheme({ extends: parent, ...overrides }: SolidDocsTheme & { extends?: SolidDocsTheme }): SolidDocsTheme {
  const profiles = { ...parent?.profiles }
  for (const [name, profile] of Object.entries(overrides.profiles ?? {}))
    profiles[name] = { renderers: mergeRenderers(parent?.profiles?.[name]?.renderers, profile.renderers) }
  return { ...parent, ...overrides,
    ...(parent?.renderers || overrides.renderers ? { renderers: mergeRenderers(parent?.renderers, overrides.renderers) } : {}),
    ...(Object.keys(profiles).length ? { profiles } : {}) }
}
