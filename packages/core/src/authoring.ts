import type { DocumentModule } from "@docs-sdk-dev/reader"
import { DocsError, type Collection, type Entry, type ReadSource, type Template } from "./model.js"
import { readPage } from "./pages.js"
import { resolveOrder } from "./template.js"
export { defineContext, doc, entity, packageDoc, include, reference, type DocumentExport } from "@docs-sdk-dev/reader"
export { defineView } from "@docs-sdk-dev/reader/collection"
export { markdown } from "./template.js"
export type { Collection, Entry, Template }

export interface SourceContext {
  scope: string
  read: ReadSource
  /** Optional synchronous host for TypeScript declaration and package metadata probes. */
  readDeclaration?(virtualPath: string): { text: string; revision: string } | undefined
  files: readonly string[]
  glob(pattern: string, options?: { exclude?: readonly string[] }): readonly string[]
  stat(path: string): Promise<{ revision: string } | undefined>
}

export interface SourceCollection<Data> {
  id: string
  scope?: string
  source?: string
  templateConfig?: string
  template: Template<Data>
  from(context: SourceContext): readonly Entry<Data>[] | Promise<readonly Entry<Data>[]>
}

/** Discover stable entry metadata and extract each entry's template data from the captured source. */
export function defineSource<Seed extends { id: string; source: string; title?: string }, Data>(adapter: {
  id: string
  discover(context: SourceContext): readonly Seed[] | Promise<readonly Seed[]>
  extract(seed: Seed, context: SourceContext): Data | Promise<Data>
}) {
  return async (context: SourceContext): Promise<Entry<Data>[]> => {
    const seeds = await adapter.discover(context)
    return Promise.all(seeds.map(async seed => ({
      ...seed, title: seed.title ?? seed.id, data: await adapter.extract(seed, context),
    })))
  }
}

/** Collect authored Markdown outside the page directory, reusing the page parser for metadata and body. */
export function files(pattern: string, options?: { exclude?: readonly string[] }) {
  return async (context: SourceContext) => Promise.all(context.glob(pattern, options).map(async source => {
    if (!source.endsWith(".md")) throw new DocsError("DOCS_PROJECT_INVALID", "The Markdown source expects .md files.", { source })
    const { id, title, slug, dimensions, description, meta, text } = readPage(context.scope + "/" + source, (await context.read(source)).text, source)
    return { id, title, description, dimensions, slug, source, data: { title, body: text, meta } }
  }))
}

export function postTemplate(): Template<{ body: string }> {
  return { id: "post", source: "@docs-sdk-dev/core/authoring", revision: "1",
    sections: [{ id: "body", build: ({ data, source }) => ({ markdown: data.body, source }) }] }
}

export function defineCollection<Data>(collection: SourceCollection<Data>): SourceCollection<Data>
export function defineCollection<Data>(collection: Collection<Data>): Collection<Data>
export function defineCollection<Data>(collection: SourceCollection<Data> | Collection<Data>) { return collection }

type TemplateSection<Data> = Template<Data>["sections"][number]
type SectionParts<Data> = Readonly<Record<string, TemplateSection<Data>["build"] | Omit<TemplateSection<Data>, "id">>>
type TemplateDeclaration<Data> = Omit<Template<Data>, "sections" | "source"> & {
  source: string | import("./source-reference.js").FileSource
  extends?: Template<Data>; order?: readonly string[]; sections: Template<Data>["sections"] | SectionParts<Data>
}

/** Declare named sections or reuse an explicit base with the same compiler and ordering semantics. */
export function defineTemplate<Data>(declaration: TemplateDeclaration<Data>): Template<Data> {
  const { extends: base, order, sections: parts, source, ...rest } = declaration
  const metadata = { ...rest, source: typeof source === "string" ? source : source.path }
  const sections: Template<Data>["sections"] = Array.isArray(parts) ? parts : Object.entries(parts).map(([id, part]) =>
    typeof part === "function" ? { id, build: part } : { ...part, id })
  if (base) return { ...extendTemplate(base, { ...metadata, sections, order }), ...metadata }
  const ids = sections.map(section => section.id)
  if (new Set(ids).size !== ids.length) throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated section in template definition.", { source: metadata.source })
  const byId = new Map(sections.map(section => [section.id, section]))
  return { ...metadata, sections: order ? resolveOrder(ids, order, metadata.source).map(id => byId.get(id)!) : sections }
}

/** Replace named sections in place and append new sections, with the same ordering rules as template configuration. */
export function extendTemplate<Data>(base: Template<Data>, extension: {
  id?: string; source: string; revision?: string; sections: Template<Data>["sections"]; order?: readonly string[]
}): Template<Data> {
  const ancestors = [...base.ancestors ?? [], { id: base.id, source: base.source, revision: base.revision }]
  if (ancestors.some(parent => parent.id === extension.id && parent.source === extension.source))
    throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Template inheritance repeats the same definition.", { source: extension.source })
  const sections = new Map(base.sections.map(section => [section.id, section]))
  for (const group of [base.sections, extension.sections]) {
    if (new Set(group.map(section => section.id)).size !== group.length)
      throw new DocsError("DOCS_SECTION_DUPLICATE", "Repeated section in template definition.", { source: extension.source })
  }
  for (const section of extension.sections) sections.set(section.id, section)
  const order = resolveOrder([...sections.keys()], extension.order ?? [], extension.source)
  return { ...base, ancestors, id: extension.id ?? base.id, source: extension.source, revision: extension.revision,
    sections: order.map(id => sections.get(id)!) }
}

export type ModuleDefinition = Pick<DocumentModule, "exports" | "imports">

export function defineModule<const Definition extends ModuleDefinition>(definition: Definition) { return definition }

export interface ModuleMount {
  scope?: string
  version?: string
  inventoryRevision?: string
  siteUrl?: string
  /** Map upstream public names to page IDs at this mount; omitted exports stay private to the mount. */
  exports?: Readonly<Record<string, string>>
  /** Rename upstream edition dimensions into the host's context vocabulary. */
  dimensions?: Readonly<Record<string, string>>
}
export function workspace(pattern: string, mounts: Readonly<Record<string, ModuleMount>> = {}) {
  return { workspace: pattern, mounts }
}

export { legacyPages, type LegacyPage } from "./legacy-page.js"

export { defineClaim } from "./contracts.js"

export * from "./source-reference.js"
