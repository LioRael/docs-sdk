import { buildSnapshot, type BuildOptions } from "@docs-sdk-dev/node/internal/site-build"
import type { Snapshot } from "@docs-sdk-dev/node/internal/project"
import type { WithWeb } from "@docs-sdk-dev/node/internal/site-build"

export async function loadSite() {
  try {
    return await import("@docs-sdk-dev/site/build")
  } catch (error) {
    if (!(
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.startsWith("Cannot find package '@docs-sdk-dev/site'")
    ))
      throw error
    return undefined
  }
}

export function buildProjectSnapshot(
  root: string,
  snapshot: Snapshot,
  options: Omit<BuildOptions, "withWeb"> = {},
) {
  return buildSnapshot(root, snapshot, { ...options, withWeb })
}

export const withWeb: WithWeb = async (...args) => {
  const site = await loadSite()
  if (site) return site.withWeb(...args)
  const { DocsError } = await import("@docs-sdk-dev/core")
  throw new DocsError(
    "DOCS_WEB_ADAPTER_MISSING",
    "Install @docs-sdk-dev/site to build or validate Web output.",
  )
}
