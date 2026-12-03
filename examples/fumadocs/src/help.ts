import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { readPage } from "@docs-sdk-dev/core"
import { loader, type StaticSource, type MetaData } from "fumadocs-core/source"
import { faqFragment } from "../../content/src/faq-fragment.ts"

/** The host owns its source files, metadata, slugs and base URL. */
export async function helpSource(file: string, slug: string) {
  const markdown = await readFile(file, "utf8")
  const path = slug + (file.endsWith(".mdx") ? ".mdx" : ".md")
  const faq = readPage(path, markdown, file)
  const data = { title: faq.title, file, markdown, references: faq.references }
  const pages: StaticSource<{ pageData: typeof data; metaData: MetaData }> = {
    files: [{ type: "page", path, data }],
  }
  return pages
}

export async function createHelpPortal(file: string, slug = "support/licensing") {
  const source = loader(await helpSource(file, slug), { baseUrl: "/handbook" })

  function readHelp(slugs: string[]) {
    const page = source.getPage(slugs)
    if (!page) return undefined
    const { help, losses, release } = faqFragment(page.data.file, page.data.markdown)
    return { url: page.url, title: page.data.title, markdown: help, losses, release }
  }
  return { source, readHelp }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const portal = await createHelpPortal(
    process.argv[2] ?? "tests/fixtures/fumadocs/content/docs/faq.md",
  )
  console.log(JSON.stringify(portal.readHelp(["support", "licensing"]), null, 2))
}
