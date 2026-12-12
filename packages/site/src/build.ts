import { capture, type Snapshot } from "@docs-sdk-dev/node/internal/project"
import { buildSnapshot, type BuildOptions } from "@docs-sdk-dev/node/internal/site-build"
import { siteWeb } from "./web.js"

export const withWeb = siteWeb(false, false)

export function buildProjectSnapshot(
  root: string,
  snapshot: Snapshot,
  options: Omit<BuildOptions, "withWeb"> = {},
  liveThemeStyles = false,
) {
  return buildSnapshot(root, snapshot, {
    ...options,
    withWeb: siteWeb(liveThemeStyles, options.editorSource === true),
  })
}

export async function buildSite(root = process.cwd(), options: Omit<BuildOptions, "withWeb"> = {}) {
  return buildProjectSnapshot(root, await capture(root, options.sourceHost?.sourceAccess), options)
}
