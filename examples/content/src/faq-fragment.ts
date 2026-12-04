import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { buildSemanticIndex, readPage, type EntityInput } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import {
  composeView,
  detachFragment,
  parseContentMarkdown,
  parseContentMdx,
  projectContent,
  type ContentReference,
  type ContentTree,
  type FragmentInclude,
} from "@docs-sdk-dev/core/content"

/** Reuse an existing Fumadocs Markdown page in product help and freeze a copy for a release note. */
export function faqFragment(source: string, markdown: string) {
  const mdx = source.endsWith(".mdx")
  const page = readPage(mdx ? "docs/faq.mdx" : "docs/faq.md", markdown, source)
  const parsed = mdx
    ? parseContentMdx(page.text, { file: source, aliases: new Map([["SupportNote", "Callout"]]) })
    : parseContentMarkdown(page.text)
  const digest = (text: string) => createHash("sha256").update(text).digest("hex")
  const include: FragmentInclude = {
    type: "include",
    target: "fragment:faq",
    overrides: {
      footer: parseContentMarkdown("Contact the support team for licensing questions.").content
        .blocks,
    },
  }
  const reference: ContentReference = {
    type: "reference",
    target: include.target,
    label: page.title,
  }
  const entities: EntityInput[] = [
    {
      id: include.target,
      type: "fragment",
      provenance: [{ source, revision: digest(markdown) }],
      data: {
        schemaVersion: 1,
        blocks: [...parsed.content.blocks, { type: "slot", name: "footer", fallback: [] }],
      } satisfies ContentTree,
    },
    {
      id: "article:faq-shortcut",
      type: "article",
      provenance: [],
      data: { schemaVersion: 1, blocks: [reference] },
    },
  ]
  const { index, diagnostics } = buildSemanticIndex([], { entities, digest })
  if (diagnostics.length) throw new Error(JSON.stringify(diagnostics))
  const reader = createSemanticReader(index)
  const live = composeView(
    { id: "help", document: include.target, context: {}, overrides: include.overrides },
    reader,
  )
  const release = detachFragment(include, {}, reader)
  const shortcut = composeView(
    {
      id: "support-menu",
      document: "article:faq-shortcut",
      context: {},
      links: { [include.target]: "/docs/faq" },
    },
    reader,
  )
  const help = projectContent(live.content)
  return {
    html: help.html,
    help: help.markdown,
    losses: help.losses,
    shortcut: projectContent(shortcut.content).markdown,
    release,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = process.argv[2] ?? "tests/fixtures/fumadocs/content/docs/faq.md"
  console.log(JSON.stringify(faqFragment(source, await readFile(source, "utf8")), null, 2))
}
