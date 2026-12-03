import { readFile, stat } from "node:fs/promises"
import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import {
  openWebPublicationView,
  type WebPublication,
} from "@docs-sdk-dev/node/internal/web-publication-reader"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createOgResourceHandler } from "@docs-sdk-dev/node/internal/og-resource"
import type { DocsPublication, NativeViews } from "./server.js"

/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export function publicPublication(file: string, nativeViews?: NativeViews) {
  let current: { revision: string; publication: Promise<DocsPublication> } | undefined
  return async () => {
    const info = await stat(file, { bigint: true })
    const revision = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":")
    if (current?.revision !== revision) {
      const publication = openPublication(file, nativeViews)
      current = { revision, publication }
      void publication.catch(() => {
        if (current?.publication === publication) current = undefined
      })
    }
    return current.publication
  }
}

export async function openPublication(
  file: string,
  nativeViews?: NativeViews,
): Promise<DocsPublication> {
  const publication: WebPublication = JSON.parse(await readFile(file, "utf8"))
  return {
    ...docsPublication(publication, nativeViews),
    ...(publication.og && { readOgResource: createOgResourceHandler(publication.og) }),
  }
}

export function openAccessPublication(
  file: string,
  access: AccessDefinition,
  nativeViews?: NativeViews,
) {
  return async (request: Request, publicRevision: string): Promise<DocsPublication> =>
    docsPublication(
      await openWebPublicationView(file, access, request, publicRevision),
      nativeViews,
    )
}

function docsPublication(publication: WebPublication, nativeViews?: NativeViews) {
  return {
    ...createCompiledPublication(publication),
    accessRequired: publication.accessRequired === true,
    metadata: publication.metadata,
    ...(nativeViews?.revision === publication.manifest.buildRevision && {
      readNativeView: (path: string) =>
        Object.hasOwn(nativeViews.modules, path) ? nativeViews.modules[path]!() : undefined,
    }),
    async serveMcp(request: Request) {
      const { servePublicationMcp } = await import("@docs-sdk-dev/node/internal/publication-mcp")
      return servePublicationMcp(request, publication)
    },
  }
}
