export { defineExampleSet } from "./example-set.js"
export {
  defineConnection,
  defineDocumentCollection,
  defineDocumentView,
  query,
  type DocumentCollection,
  type DocumentQuery,
  type DocumentQueryRow,
  type DocumentViewDefinition,
  type Connection,
  type SourceView,
  type ViewModule,
  type ProjectView,
  type ProjectViewDefinition,
  type SourceViewDefinition,
} from "./project-resources.js"
export { defineDerivedSection } from "./generation.js"
export { defineMetadata, type MetadataDefinition } from "./metadata-authoring.js"
export type { MetadataInput } from "./metadata.js"
export { defineOgTemplate, defineOgRenderer } from "./og.js"
import type { DocumentModule } from "@docs-sdk-dev/reader"
import type { Collection, Entry, Template } from "./model.js"
import type { TemplateDefinition } from "./template.js"
import { defineSource, type SourceInstance } from "./source.js"
import { readPage } from "./pages.js"
import type { AccessRule } from "./access.js"
export {
  doc,
  entity,
  packageDoc,
  include,
  reference,
  type DocumentExport,
} from "@docs-sdk-dev/reader"
export { defineSourceView } from "@docs-sdk-dev/reader/collection"
import { defineView as defineReaderView } from "@docs-sdk-dev/reader/collection"
import type { DocumentViewDefinition } from "./project-resources.js"

/** @deprecated Use defineSourceView for Source records or defineDocumentView for published documents. */
export const defineView = defineReaderView as typeof defineReaderView & {
  (definition: DocumentViewDefinition): DocumentViewDefinition
}
export {
  defineDocument,
  defineTemplate,
  extendTemplate,
  markdown,
  type TemplateDefinition,
} from "./template.js"
export type { Collection, Entry, Template }
export type { ExampleVerification } from "./model.js"

export interface SourceCollection<Data> {
  access?: AccessRule
  id: string
  scope?: string
  source?: string
  templateConfig?: string
  /** Structured changes allowed on the registered configuration. An empty list makes it inspect-only. */
  templateOperations?: readonly "section.move"[]
  template?: Template<Data>
  from: SourceInstance<Data> | readonly SourceInstance<Data>[]
  where?: (Data extends object ? Partial<Data> : never) | ((data: Data) => boolean)
  sortBy?: keyof Data & string
}

/** Read original documents once; a template may also consume their title, metadata and authored body. */
export function files(pattern: string, options?: { exclude?: readonly string[] }) {
  const literal = pattern.split(/[*?{\[]/, 1)[0]!
  const prefix = literal.slice(0, literal.lastIndexOf("/") + 1)
  const directory = prefix.replace(/\/$/, "")
  return defineSource({
    documentScope: /^(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(directory) ? directory : "docs",
    async load(context) {
      const records = await Promise.all(
        context
          .glob(pattern, options)
          .filter((path) => /(?:\.mdx?|\.doc\.json)$/.test(path))
          .map(async (source) => {
            const page = readPage(
              context.scope + "/" + source.slice(prefix.length),
              (await context.read(source)).text,
              source,
            )
            const { id, title, slug, dimensions, dimensionDefinitions, description, meta, text } =
              page
            return {
              id,
              title,
              description,
              when: page.when,
              availability: page.availability,
              dimensions,
              dimensionDefinitions,
              slug,
              source,
              document: page,
              data: { title, body: text, meta },
            }
          }),
      )
      return { records }
    },
  })
}

export function postTemplate(): Template<{ body: string }> {
  return {
    id: "post",
    source: "@docs-sdk-dev/core/authoring",
    revision: "1",
    sections: [{ id: "body", build: ({ data, source }) => ({ markdown: data.body, source }) }],
  }
}

/** A convention can supply the ID and resolve a referenced template's origin. */
export type SourceCollectionDefinition<Data> = Omit<SourceCollection<Data>, "id" | "template"> & {
  id?: string
  template?: TemplateDefinition<Data>
}
export function defineCollection<
  Data,
  From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"],
>(
  collection: Omit<SourceCollection<NoInfer<Data>>, "template" | "from"> & {
    from: From
    scope: string
    template: Template<Data>
  },
): Omit<SourceCollection<Data>, "from"> & { from: From; scope: string; template: Template<Data> }
export function defineCollection<Data>(collection: SourceCollection<Data>): SourceCollection<Data>
export function defineCollection<
  Data,
  From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"],
>(
  collection: Omit<SourceCollectionDefinition<NoInfer<Data>>, "template" | "from"> & {
    from: From
    template: TemplateDefinition<Data>
  },
): Omit<SourceCollectionDefinition<Data>, "from"> & {
  from: From
  template: TemplateDefinition<Data>
}
export function defineCollection<Data>(
  collection: SourceCollectionDefinition<Data>,
): SourceCollectionDefinition<Data>
export function defineCollection<Data>(collection: SourceCollectionDefinition<Data>) {
  return collection
}

export type ModuleDefinition = Pick<DocumentModule, "exports" | "imports">

export function defineModule<const Definition extends ModuleDefinition>(definition: Definition) {
  return definition
}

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

export { defineClaim } from "./contracts.js"

export * from "./source-reference.js"
