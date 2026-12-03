import { readFile, stat } from "node:fs/promises"
import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import { openWebPublicationView, type WebPublication } from "@docs-sdk-dev/node/internal/web-publication-reader"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import type { DocsPublication } from "./server.js"

/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export function publicPublication(file: string) {
  let current: { revision: string; publication: Promise<DocsPublication> } | undefined
  return async () => {
    const info = await stat(file, { bigint: true })
    const revision = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":")
    if (current?.revision !== revision) {
      const publication = openPublication(file)
      current = { revision, publication }
      void publication.catch(() => { if (current?.publication === publication) current = undefined })
    }
    return current.publication
  }
}

export async function openPublication(file: string): Promise<DocsPublication> {
  const publication: WebPublication = JSON.parse(await readFile(file, "utf8"))
  return docsPublication(publication)
}

export function openAccessPublication(file: string, access: AccessDefinition) {
  return async (request: Request, publicRevision: string): Promise<DocsPublication> =>
    docsPublication(await openWebPublicationView(file, access, request, publicRevision))
}

function docsPublication(publication: WebPublication) {
  return {
    ...createCompiledPublication(publication),
    accessRequired: publication.accessRequired === true,
    async serveMcp(request: Request) {
      const { servePublicationMcp } = await import("@docs-sdk-dev/node/internal/publication-mcp")
      return servePublicationMcp(request, publication)
    },
  }
}
