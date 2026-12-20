import { factContext, selectDocumentFact } from "./document-reader.js"
import { createDocumentSelector } from "./document-selection.js"
import { contextualSearch } from "./context-search.js"
import { openPinnedReader, type PublicationHost } from "./document-reader.js"
import { DocsError } from "./model.js"
import type { OpenDocumentModule } from "./module.js"
import { doc, type ContentView, type packageDoc } from "./references.js"
import type { CollectionRecord } from "./collection-view.js"
import type { createSemanticLoader } from "./reader.js"
import { resolveContext, type Context, type EntityType } from "./semantic.js"
import type { createRetrieval, RetrievalQueryOptions, SearchDefinition } from "./retrieval.js"

type LocalRef = string | ReturnType<typeof doc>
type PackageRef = ReturnType<typeof packageDoc>
type ContextBound<Reader> = Reader & {
  withContext(dimensions: Context): ContextBound<Reader>
}

export async function openDocs({
  revision,
  host,
  packages = [],
  publicSearch,
}: {
  revision: string
  host: PublicationHost
  packages?: readonly OpenDocumentModule[]
  /** Opt in only for pinned public artifacts. The adapter receives search queries. */
  publicSearch?: SearchDefinition
}) {
  const modules = new Map(packages.map((module) => [module.software.name, module]))
  if (modules.size !== packages.length)
    throw new DocsError(
      "DOCS_REFERENCE_CONFLICT",
      "Select one publication per imported software package.",
    )
  const pinned = await openPinnedReader(revision, host)
  const selectDocument = createDocumentSelector(pinned.reader, pinned.manifest)
  let retrieval: Promise<ReturnType<typeof createRetrieval>> | undefined
  function searchEngine() {
    retrieval ??= Promise.all([import("./retrieval.js"), import("./search-view.js")])
      .then(async ([{ createRetrieval }, { readPublishedSearchIndex }]) => {
        const index = await readPublishedSearchIndex(pinned)
        const publication = { revision: pinned.buildRevision, inventoryRevision: revision, index }
        return createRetrieval(
          publicSearch ? { ...publication, audience: "public", search: publicSearch } : publication,
        )
      })
      .catch((error) => {
        retrieval = undefined
        throw error
      })
    return retrieval
  }
  let facts: Promise<ReturnType<typeof createSemanticLoader>> | undefined
  async function semantic() {
    const pointer = pinned.manifest.semantic
    if (!pointer) return undefined
    facts ??= import("./reader.js")
      .then(({ createSemanticLoader }) => createSemanticLoader(pointer, pinned.readText))
      .catch((error) => {
        facts = undefined
        throw error
      })
    return facts
  }
  function scoped(context: Context) {
    type ReadOptions = { section?: string; fallback?: Context }
    function read(ref: LocalRef, options?: ReadOptions) {
      return readSelection(ref, context, options)
    }
    async function readSelection(ref: LocalRef, selection: Context, options?: ReadOptions) {
      const target = typeof ref === "string" ? doc(ref) : ref
      const section = options?.section ?? target.section
      const result = selectDocument(
        { ...target, dimensions: selection },
        { fallback: options?.fallback },
      )
      if (result.status === "ambiguous") return result
      if (result.status === "unsupported-context")
        return { status: "unavailable" as const, available: result.available }
      if (result.status === "not-found") return { status: "missing" as const }
      const value = await pinned.reader.read(result.value, section)
      if (!value) return { status: "missing" as const }
      return {
        status: result.status,
        value,
        identity: result.value.identity,
        revision,
        ...(result.resolution && { resolution: result.resolution }),
      }
    }
    function readPackage(ref: PackageRef) {
      return readPackageSelection(ref, context)
    }
    async function readPackageSelection(ref: PackageRef, selection: Context) {
      const module = modules.get(ref.package)
      if (!module)
        throw new DocsError(
          "DOCS_REFERENCE_DENIED",
          "The host has not supplied a pinned publication for " + ref.package + ".",
        )
      const result = await module.readExport(ref.export, selection)
      if (result.status === "exact" && result.kind !== "markdown")
        throw new DocsError(
          "DOCS_REFERENCE_INVALID",
          "Document composition requires a page or section export: " + ref.export,
        )
      if (result.status === "not-found") return { status: "missing" as const, ref }
      if (result.status === "unsupported-context")
        return { status: "unavailable" as const, available: result.available, ref }
      return result
    }
    function compose(refs: readonly LocalRef[]): Promise<Awaited<ReturnType<typeof read>>[]>
    function compose(
      refs: readonly (LocalRef | PackageRef)[] | ContentView,
    ): Promise<(Awaited<ReturnType<typeof read>> | Awaited<ReturnType<typeof readPackage>>)[]>
    function compose(refs: readonly (LocalRef | PackageRef)[] | ContentView) {
      async function readTarget(ref: LocalRef | PackageRef, pins?: Context) {
        const selection = pins ? { ...context, ...pins } : context
        const result =
          typeof ref === "object" && "package" in ref
            ? await readPackageSelection(ref, selection)
            : await readSelection(ref, selection)
        if (
          pins &&
          "identity" in result &&
          result.identity &&
          Object.entries(pins).some(([name, value]) => result.identity?.dimensions[name] !== value)
        )
          return { status: "unavailable" as const, available: [result.identity.dimensions] }
        return result
      }
      return Promise.all(
        "content" in refs
          ? refs.content.map(({ include, dimensions }) => readTarget(include, dimensions))
          : refs.map((ref) => readTarget(ref)),
      )
    }
    async function retrieve(query: string, options: RetrievalQueryOptions = {}) {
      options.signal?.throwIfAborted()
      const requested = { ...context, ...options.context }
      const retrieval = await searchEngine()
      if (
        !pinned.manifest.dimensionDeclarations?.length &&
        !pinned.manifest.documents.some(({ when }) => when)
      )
        return retrieval.query(query, { ...options, context: requested })
      const edition = contextualSearch(pinned.manifest, pinned.reader, requested).options
      return retrieval.query(query, {
        ...options,
        locale: options.locale ?? edition.locale,
        context: undefined,
        acceptDocument: (variant) =>
          edition.acceptDocument(variant) &&
          (!options.acceptDocument || options.acceptDocument(variant)),
      })
    }
    return {
      revision,
      read,
      readPackage,
      compose,
      manifest: pinned.manifest,
      readText: pinned.readText,
      reader: pinned.reader,
      async resolve(id: string, dimensions: Context = {}) {
        const loader = await semantic()
        if (!loader) return { status: "not-found" as const }
        const requested = { ...context, ...dimensions }
        const result = await loader.resolve(id, factContext(pinned.reader, id, requested))
        return selectDocumentFact(pinned.reader, result, requested)
      },
      /** Resolve only the members declared by a published facts collection, in its recorded order. */
      async collection<Value>(
        name: string,
        project: (data: unknown, id: string) => Value,
        options: { type?: EntityType } = {},
      ) {
        const loader = await semantic()
        const catalog = "catalog:" + name
        if (
          !loader ||
          (await loader.resolve(catalog, factContext(pinned.reader, catalog, context))).status !==
            "exact"
        )
          throw new DocsError("DOCS_QUERY_SOURCE", "Missing published collection " + name + ".")
        const membership = await loader.relations(catalog, {
          type: "contains",
          context: factContext(pinned.reader, catalog, context),
        })
        const ids = [...new Set(membership.map((edge) => edge.target))].filter(
          (id) => !options.type || id.startsWith(options.type + ":"),
        )
        const records: CollectionRecord<Value>[] = []
        for (const id of ids) {
          const selected = await loader.resolve(id, factContext(pinned.reader, id, context))
          if (selected.status === "ambiguous")
            throw new DocsError("DOCS_QUERY_AMBIGUOUS", "Ambiguous editions of " + id + ".")
          if (selected.status !== "exact") continue
          const variant = selected.value
          records.push({
            id,
            context: variant.context,
            revision: variant.revision,
            value: project(variant.data, id),
            provenance: variant.provenance,
          })
        }
        return records
      },
      async entities<Value>(
        type: EntityType,
        project: (data: unknown, id: string) => Value,
        subjectPrefix = "",
      ) {
        const records: CollectionRecord<Value>[] = []
        const loader = await semantic()
        if (!loader) return records
        for await (const entity of loader.entities({ type, subjectPrefix })) {
          const selected = resolveContext(
            entity.variants,
            factContext(pinned.reader, entity.id, context),
          )
          if (selected.status === "ambiguous")
            throw new DocsError("DOCS_QUERY_AMBIGUOUS", "Ambiguous editions of " + entity.id + ".")
          if (selected.status !== "exact") continue
          const variant = selected.value
          records.push({
            id: entity.id,
            context: variant.context,
            revision: variant.revision,
            provenance: variant.provenance,
            value: project(variant.data, entity.id),
          })
        }
        return records
      },
      retrieve,
      async search(query: string, options?: RetrievalQueryOptions) {
        options?.signal?.throwIfAborted()
        if (!pinned.manifest.search || !query.trim()) return []
        return (await retrieve(query, options)).hits.map(({ result }) => result)
      },
    }
  }
  function bindContext(requested: Context): ContextBound<ReturnType<typeof scoped>> {
    const invalid = pinned.reader
      .context({ scope: "", id: "" }, { requested })
      .reasons.find(({ reason }) => reason === "value")
    if (invalid)
      throw new DocsError(
        "DOCS_CONTEXT_UNAVAILABLE",
        "Unsupported " + invalid.key + " choice: " + invalid.requested,
        {
          field: invalid.key,
        },
      )
    return {
      ...scoped(requested),
      withContext(dimensions) {
        return bindContext({ ...requested, ...dimensions })
      },
    }
  }
  return bindContext({})
}
