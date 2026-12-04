import { capture, type Snapshot } from "@docs-sdk-dev/node/internal/project"
import { buildSnapshot, type BuildOptions } from "@docs-sdk-dev/node/internal/site-build"
import { withWeb } from "./web.js"

export { withWeb }

export function buildProjectSnapshot(
  root: string,
  snapshot: Snapshot,
  options: Omit<BuildOptions, "withWeb"> = {},
) {
  return buildSnapshot(root, snapshot, { ...options, withWeb })
}

export async function buildSite(root = process.cwd(), options: Omit<BuildOptions, "withWeb"> = {}) {
  return buildProjectSnapshot(root, await capture(root, options.sourceHost?.sourceAccess), options)
}
