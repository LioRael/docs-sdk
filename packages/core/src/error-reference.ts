import { defineExtension, type Extension } from "./extensions.js"
import type { SectionOverride } from "./model.js"
import type { RelationContribution } from "./semantic.js"
import { defineSource } from "./source.js"
import { defineTemplate } from "./template.js"
import { readErrorTable } from "./error-table.js"

/**
 * Publish localized Markdown error tables. Each category gets a page, and each
 * code gets a separately searchable section backed by a located error fact.
 */
export function errorReference(options: {
  scope: string
  catalogs: readonly { source: string; dimensions?: Record<string, string> }[]
}): Extension {
  const { scope, catalogs } = options
  const template = defineTemplate({
    id: "error-reference",
    source: "@docs-sdk-dev/core/authoring",
    revision: "1",
    sections: { "catalog.intro": () => null },
  })
  const from = defineSource({
    sourceId: "errors/" + scope,
    async load(host) {
      const records = []
      const relations: RelationContribution[] = []
      for (const { source, dimensions } of catalogs) {
        const { text, revision } = await host.read(source)
        const location = (line: number) => ({
          source,
          revision,
          range: { start: line, end: line },
        })
        for (const { id, title, errors } of readErrorTable(text, source)) {
          const sections: Record<string, SectionOverride> = {}
          const entities = []
          for (const { line, exampleLine, ...data } of errors) {
            const subject = scope + "/" + id + "#"
            const target = "error:" + subject + data.code
            const provenance = [location(line), ...(exampleLine ? [location(exampleLine)] : [])]
            sections[data.anchor] = {
              title: data.code,
              position: { after: "catalog.intro" },
              replace: {
                source,
                markdown: data.example ? data.recovery + "\n\n" + data.example : data.recovery,
              },
            }
            entities.push({
              id: target,
              type: "error",
              context: dimensions,
              data,
              provenance,
            })
            relations.push({
              type: "derivedFrom",
              source: "section:" + subject + data.anchor,
              sourceContext: dimensions,
              target,
              provenance,
            })
          }
          records.push({ id, title, source, dimensions, sections, entities, data: {} })
        }
      }
      return { records, relations }
    },
  })
  return defineExtension({
    id: "presets/error-reference/" + scope,
    version: "1",
    sources: [from],
    collections: [{ id: scope, scope, template, from }],
  })
}
