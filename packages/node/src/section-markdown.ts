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
