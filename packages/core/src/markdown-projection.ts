import type { Document, Section } from "./model.js"

const heading = (text: string) => text.replace(/[\\`*_[\]<>#]/g, "\\$&").replace(/\r?\n/g, " ")
/** The ATX heading line a titled section starts with. */
export const sectionTitleMarkdown = (title: string) => `## ${heading(title)}`
export function sectionMarkdown(section: Section) {
  return (
    [
      ...(section.title ? [sectionTitleMarkdown(section.title)] : []),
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
