import type { DocumentModule } from "@docs-sdk-dev/reader"
import { DocsError, type Collection, type Entry, type ReadSource, type Template } from "./model.js"
import { resolveOrder } from "./template.js"
export { doc, entity, type DocumentExport } from "@docs-sdk-dev/reader"
export { defineTemplate, markdown } from "./template.js"
export type { Collection, Entry, Template }

export interface SourceContext {
  scope: string
  read: ReadSource
  files: readonly string[]
}

export interface SourceCollection<Data> {
  id: string
  scope?: string
  source?: string
  templateConfig?: string
  template: Template<Data>
  from(context: SourceContext): readonly Entry<Data>[] | Promise<readonly Entry<Data>[]>
}

export function defineCollection<Data>(collection: SourceCollection<Data>): SourceCollection<Data>
export function defineCollection<Data>(collection: Collection<Data>): Collection<Data>
export function defineCollection<Data>(collection: SourceCollection<Data> | Collection<Data>) { return collection }

/** Replace named sections in place and append new sections, with the same ordering rules as template configuration. */
export function extendTemplate<Data>(base: Template<Data>, extension: {
  id?: string; source: string; revision?: string; sections: Template<Data>["sections"]; order?: readonly string[]
}): Template<Data> {
  const sections = new Map(base.sections.map(section => [section.id, section]))
  for (const group of [base.sections, extension.sections]) {
    if (new Set(group.map(section => section.id)).size !== group.length)
      throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated section in template definition.", { source: extension.source })
  }
  for (const section of extension.sections) sections.set(section.id, section)
  const order = resolveOrder([...sections.keys()], extension.order ?? [], extension.source)
  return { ...base, id: extension.id ?? base.id, source: extension.source, revision: extension.revision,
    sections: order.map(id => sections.get(id)!) }
}

export type ModuleDefinition = Pick<DocumentModule, "exports" | "imports">

export function defineModule<const Definition extends ModuleDefinition>(definition: Definition) { return definition }
