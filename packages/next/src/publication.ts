import { readFile, stat } from "node:fs/promises"
import { documentMarkdown, sectionMarkdown, type Document } from "@docs-sdk-dev/core"
import { createReader, createSearch, createSemanticReader } from "@docs-sdk-dev/core/reader"
import type { WebPublication } from "@docs-sdk-dev/node/internal/web-publication"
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
  const { manifest, documents, search, semantic, contexts, resources }: WebPublication = JSON.parse(await readFile(file, "utf8"))
  const pages = new Map(documents.map(page => [page.key, page]))
  let searcher: ReturnType<typeof createSearch> | undefined
  let facts: ReturnType<typeof createSemanticReader> | undefined
  function readDocument(entry: { key: string }): Document {
    const page = pages.get(entry.key)
    if (!page) throw new Error("Missing compiled document: " + entry.key)
    return page
  }
  const markdown = new Map<string, () => string>()
  for (const record of manifest.documents) {
    markdown.set(record.markdown, () => documentMarkdown(readDocument(record)))
    for (const section of record.sections) markdown.set(section.markdown, () => {
      const selected = readDocument(record).sections.find(item => item.id === section.id)
      if (!selected) throw new Error("Missing compiled section: " + section.id)
      return sectionMarkdown(selected)
    })
  }
  const reader = createReader(manifest, async path => {
    const read = markdown.get(path)
    if (!read) throw new Error("Missing publication Markdown: " + path)
    return read()
  })
  return { manifest, readDocument, reader, readContext: page => contexts && Object.hasOwn(contexts, page.key) ? contexts[page.key] : undefined,
    ...(resources && { readResource: (path: string) => Object.hasOwn(resources, path) ? resources[path] : undefined }),
    readMarkdown: page => documentMarkdown(readDocument(page)),
    search: (text, options) => (searcher ??= createSearch(search)).query(text, options).results,
    ...(semantic && { resolve: (id, context) => (facts ??= createSemanticReader(semantic)).resolve(id, context) }),
  }
}
