import { documentMarkdown, sectionMarkdown, type Document } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"
import { createHash } from "node:crypto"

type Section = Manifest["documents"][number]["sections"][number]
type WriteMarkdown = (path: string, value: string) => Promise<void>
type WriteHeadingMarkdown = (text: string) => Promise<string>

/** Own one writer per publication. Each exact heading body is written once, even across editions. */
export function createHeadingMarkdownWriter(write: WriteMarkdown): WriteHeadingMarkdown {
  const written = new Map<string, Promise<void>>()
  return async (text) => {
    // Use the full digest without hex expansion. The double hyphen cannot occur in a route segment.
    const hash = createHash("sha256").update(text).digest("base64url")
    const path = `content/heading--/${hash}.md`
    let pending = written.get(path)
    if (!pending) {
      pending = write(path, text)
      written.set(path, pending)
    }
    await pending
    return path
  }
}

/** Bound read amplification on static hosts that cannot serve verifiable byte ranges. */
export async function writeSectionMarkdown(
  section: Section,
  text: string,
  write: WriteMarkdown,
  writeHeading?: WriteHeadingMarkdown,
) {
  await write(section.markdown, text)
  if (text.length < 32768 || !section.headingRanges) return
  for (const [index, [start, end]] of section.headingRanges.entries()) {
    if (end - start > text.length / 2) continue
    const markdown = text.slice(start, end).trim() + "\n"
    const path = writeHeading
      ? await writeHeading(markdown)
      : section.markdown + ".headings/" + index + ".md"
    if (!writeHeading) await write(path, markdown)
    section.headingFiles ??= {}
    section.headingFiles[index] = path
  }
}

/** The document, section and optional heading files all use one compiled projection. */
export async function writeDocumentMarkdown(
  page: Manifest["documents"][number],
  document: Document,
  write: WriteMarkdown,
  project: (text: string) => string = (text) => text,
  baseline = project(documentMarkdown(document)),
  writeHeading?: WriteHeadingMarkdown,
) {
  await write(page.markdown, baseline)
  for (const [index, section] of document.sections.entries())
    await writeSectionMarkdown(
      page.sections[index]!,
      project(sectionMarkdown(section)),
      write,
      writeHeading,
    )
  for (const [position, variant] of (document.contextVariants ?? []).entries()) {
    const projection = page.contextVariants![position]!
    await write(projection.markdown, project(documentMarkdown(variant.document)))
    for (const [index, section] of variant.document.sections.entries())
      await writeSectionMarkdown(
        projection.sections[index]!,
        project(sectionMarkdown(section)),
        write,
        writeHeading,
      )
  }
}
