import type { Document, Section } from "./model.js"
import type { Manifest } from "./reader.js"

const heading = (text: string) => text.replace(/[\\`*_[\]<>#]/g, "\\$&").replace(/\r?\n/g, " ")
export function sectionMarkdown(section: Section) {
  return [...(section.title ? [`## ${heading(section.title)}`] : []), ...section.artifacts.map(artifact => artifact.markdown)].join("\n\n") + "\n"
}
export function documentMarkdown(document: Document) {
  return [`# ${heading(document.title)}`, ...document.sections.map(section => sectionMarkdown(section).trimEnd())].join("\n\n") + "\n"
}
export function createManifest(documents: Document[], buildRevision: string): Manifest {
  return { schemaVersion: 1, buildRevision, documents: documents.map(document => {
    const base = `content${document.route}`
    return {
      key: document.key, identity: document.identity, route: document.route, title: document.title,
      ...(document.description ? { description: document.description } : {}), mode: document.mode,
      template: document.template, provenance: document.provenance, markdown: `${base}index.md`,
      sections: document.sections.map(section => ({
        id: section.id, title: section.title, markdown: `${base}sections/${section.id}.md`,
        provenance: section.artifacts.flatMap(artifact => artifact.provenance),
      })),
      ...(() => {
        const losses = document.sections.flatMap(section => section.artifacts.flatMap(artifact =>
          (artifact.losses ?? []).map(loss => ({ ...loss, section: section.id }))))
        return losses.length ? { losses } : {}
      })(),
    }
  }) }
}
