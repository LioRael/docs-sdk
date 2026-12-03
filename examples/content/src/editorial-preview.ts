import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import {
  createEditSession,
  createMemoryContentStore,
  createPublishedView,
  supportsPublication,
  type ContentStore,
} from "@docs-sdk-dev/core/edit"
import { faqFragment } from "./faq-fragment.js"

/** Preview a source edit in embedded help, publish the reviewed revision, then restore the earlier publication. */
export async function editorialPreview(
  source: string,
  from: string,
  to: string,
  store: ContentStore = createMemoryContentStore((text) =>
    createHash("sha256").update(text).digest("hex"),
  ),
) {
  const markdown = await readFile(source, "utf8")
  const original = await store.commit(source, null, { format: "markdown", source: markdown })
  const publication = supportsPublication(store) ? store : undefined
  const previous = await publication?.publish(null, { [source]: original.revision })
  const session = createEditSession(original, store)
  const start = markdown.indexOf(from)
  session.apply([
    { type: "source.replace", start, end: start + from.length, expected: from, text: to },
  ])
  const draft = session.preview()
  if (draft.format !== "markdown") throw new Error("Expected Markdown.")
  const preview = faqFragment(source, draft.source)
  const saved = await session.commit()
  if (!publication || !previous)
    return { preview: preview.help, published: null, restored: null, draft: saved }
  const released = await publication.publish(previous.revision, { [source]: saved.revision })
  const publicHelp = createPublishedView(publication, released, [source])
  await publication.rollback(released.revision, previous.revision)
  const [published] = await publicHelp.exportDocuments()
  return {
    preview: preview.help,
    published,
    restored: await publication.readPublished(source),
    draft: await store.read(source),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(
    JSON.stringify(
      await editorialPreview(
        "tests/fixtures/fumadocs/content/docs/faq.md",
        "MIT",
        "MIT (reviewed)",
      ),
      null,
      2,
    ),
  )
}
