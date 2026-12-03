import type { Document, Section } from "./model.js"
import {
  createReader as read,
  openPinnedReader as open,
  type Manifest,
  type PublicationHost,
  type LegacyHeadingRanges,
} from "@docs-sdk-dev/reader"
export {
  doc,
  classifyLink,
  resolveContext,
  readingContext,
  sharedPageContext,
  type ReadingPreferences,
  documentKey,
  readPublicationArtifacts,
  type Manifest,
  type PublicationHost,
} from "@docs-sdk-dev/reader"

const legacyHeadings: LegacyHeadingRanges = async (markdown, section) => {
  const { headingRanges } = await import("./markdown-parser.js")
  return headingRanges(markdown, section)
}

export function createReader(manifest: Manifest, readText: (path: string) => Promise<string>) {
  return read(manifest, readText, legacyHeadings)
}

export function openPinnedReader(revision: string, host: PublicationHost) {
  return open(revision, host, legacyHeadings)
}

const heading = (text: string) => text.replace(/[\\`*_[\]<>#]/g, "\\$&").replace(/\r?\n/g, " ")
export function sectionMarkdown(section: Section) {
  return (
    [
      ...(section.title ? [`## ${heading(section.title)}`] : []),
      ...section.artifacts.map((artifact) => artifact.markdown),
    ].join("\n\n") + "\n"
  )
}
export function documentMarkdownTitle(document: Document) {
  return `# ${heading(document.title)}`
}

export function documentMarkdown(document: Document) {
  return (
    [
      documentMarkdownTitle(document),
      ...document.sections.map((section) => sectionMarkdown(section).trimEnd()),
    ].join("\n\n") + "\n"
  )
}
