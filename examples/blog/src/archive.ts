import { createHash } from "node:crypto"
import { readFile, readdir } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { readPage } from "@docs-sdk-dev/core"
import { queryCollection, type CollectionRecord } from "@docs-sdk-dev/core/collection"
import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"

type Post = { title: string; published?: string; category: string; body: string; draft: boolean }

export async function blogArchive() {
  const directory = new URL("../posts/", import.meta.url)
  const records: CollectionRecord<Post>[] = []
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".md")) continue
    const source = `posts/${name}`
    const text = await readFile(new URL(name, directory), "utf8")
    const page = readPage(source, text, source)
    const { published, category, draft } = page.meta ?? {}
    if (typeof category !== "string" || published !== undefined && typeof published !== "string")
      throw new Error(`Invalid post metadata in ${source}.`)
    records.push({ id: page.id, revision: createHash("sha256").update(text).digest("hex"), provenance: [{ source }],
      value: { title: page.title, published, category, draft: draft === true, body: page.text } })
  }
  const archive = queryCollection(records, { filter: post => !post.draft && !!post.published,
    compare: (a, b) => b.published!.localeCompare(a.published!), groupBy: post => post.category })
  return { archive: archive.groups.map(group => ({ category: group.key, posts: group.items.map(item => item.value.title) })),
    articles: archive.items.map(item => ({ id: item.id, html: projectContent(parseContentMarkdown(item.value.body).content).html,
      revision: item.revision, provenance: item.provenance })) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(await blogArchive(), null, 2))
