import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import {
  openAccessPublication as openHostAccessPublication,
  openPublication as openHostPublication,
  publicPublication as hostPublicPublication,
} from "@docs-sdk-dev/node/internal/docs-host"
import type { DocsPublication, NativeViews } from "./server.js"

/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export function publicPublication(
  file: string,
  nativeViews?: NativeViews,
): () => Promise<DocsPublication> {
  return hostPublicPublication(file, nativeViews)
}

export function openPublication(file: string, nativeViews?: NativeViews): Promise<DocsPublication> {
  return openHostPublication(file, nativeViews)
}

export function openAccessPublication(
  file: string,
  access: AccessDefinition,
  nativeViews?: NativeViews,
): (request: Request, publicRevision: string) => Promise<DocsPublication> {
  return openHostAccessPublication(file, access, nativeViews)
}
