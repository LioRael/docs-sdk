import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { readPage } from "@docs-sdk-dev/core"
import { loader, type StaticSource, type MetaData } from "fumadocs-core/source"
import { faqFragment } from "../../content/src/faq-fragment.ts"

/** The host owns its source files, metadata, slugs and base URL. */
export async function createHelpPortal(file: string) {
  const markdown = await readFile(file, "utf8")
  const path = file.endsWith(".mdx") ? "support/licensing.mdx" : "support/licensing.md"
  const faq = readPage(path, markdown, file)
  const data = { title: faq.title, file, markdown }
  const pages: StaticSource<{ pageData: typeof data; metaData: MetaData }> = {
    files: [{ type: "page", path, data }],
  }
  const source = loader(pages, { baseUrl: "/handbook" })

  function readHelp(slugs: string[]) {
    const page = source.getPage(slugs)
    if (!page) return undefined
    const { help, release } = faqFragment(page.data.file, page.data.markdown)
    return { url: page.url, title: page.data.title, markdown: help, release }
  }
  return { source, readHelp }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const portal = await createHelpPortal(process.argv[2] ?? "tests/fixtures/fumadocs/content/docs/faq.md")
  console.log(JSON.stringify(portal.readHelp(["support", "licensing"]), null, 2))
}
