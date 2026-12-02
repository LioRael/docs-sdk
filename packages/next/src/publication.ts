import { readFile } from "node:fs/promises"
import { documentMarkdown, type Document } from "@docs-sdk-dev/core"
import { createSearch } from "@docs-sdk-dev/core/reader"
import type { WebPublication } from "@docs-sdk-dev/node/internal/web-publication"
import type { DocsPublication } from "./server.js"

export async function openPublication(file: string): Promise<DocsPublication> {
  const { manifest, documents, search }: WebPublication = JSON.parse(await readFile(file, "utf8"))
  const pages = new Map(documents.map(page => [page.key, page]))
  let reader: ReturnType<typeof createSearch> | undefined
  function readDocument(entry: { key: string }): Document {
    const page = pages.get(entry.key)
    if (!page) throw new Error("Missing compiled document: " + entry.key)
    return page
  }
  return { manifest, readDocument, readMarkdown: page => documentMarkdown(readDocument(page)),
    search: (text, options) => (reader ??= createSearch(search)).query(text, options).results }
}
