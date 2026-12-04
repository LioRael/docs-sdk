import { documentMarkdown, sectionMarkdown, type Document } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"

type Section = Manifest["documents"][number]["sections"][number]

/** Bound read amplification on static hosts that cannot serve verifiable byte ranges. */
export async function writeSectionMarkdown(
  section: Section,
  text: string,
  write: (path: string, value: string) => Promise<void>,
) {
  await write(section.markdown, text)
  if (text.length < 32768 || !section.headingRanges) return
  for (const [index, [start, end]] of section.headingRanges.entries()) {
    if (end - start > text.length / 2) continue
    const path = section.markdown + ".headings/" + index + ".md"
    await write(path, text.slice(start, end).trim() + "\n")
    section.headingFiles ??= {}
    section.headingFiles[index] = path
  }
}

/** The document, section and optional heading files all use one compiled projection. */
export async function writeDocumentMarkdown(
  page: Manifest["documents"][number],
  document: Document,
  write: (path: string, value: string) => Promise<void>,
  project: (text: string) => string = (text) => text,
  baseline = project(documentMarkdown(document)),
) {
  await write(page.markdown, baseline)
  for (const [index, section] of document.sections.entries())
    await writeSectionMarkdown(page.sections[index]!, project(sectionMarkdown(section)), write)
  for (const [position, variant] of (document.contextVariants ?? []).entries()) {
    const projection = page.contextVariants![position]!
    await write(projection.markdown, project(documentMarkdown(variant.document)))
    for (const [index, section] of variant.document.sections.entries())
      await writeSectionMarkdown(
        projection.sections[index]!,
        project(sectionMarkdown(section)),
        write,
      )
  }
}
