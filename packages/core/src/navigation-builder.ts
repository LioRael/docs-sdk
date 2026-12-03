import {
  createDirectoryNavigation,
  localizedTitles,
  type NavigationNode,
  doc,
  DocsError,
  resolveContext,
  type Context,
  type PublishedNavigation,
  type NavigationPlacement,
  type SemanticIndex,
} from "@docs-sdk-dev/reader"
import { queryCollection, type CollectionRecord } from "@docs-sdk-dev/reader/collection"
import { pageAnchors } from "./outputs.js"
import type { Document } from "./model.js"
import { localizedText, type LocalizedText } from "./navigation.js"

type Reference = ReturnType<typeof doc>
type NodeOptions = { id?: string; title?: LocalizedText; context?: Context }
export type NavigationDefinition = NodeOptions &
  (
    | {
        kind: "group"
        label: LocalizedText
        role?: string
        description?: LocalizedText
        children: readonly NavigationDefinition[]
      }
    | { kind: "document"; ref: Reference }
    | { kind: "link"; href: string; label: LocalizedText }
    | { kind: "collection"; collection: string }
    | {
        kind: "query"
        type: string
        where?: Readonly<Record<string, string | number | boolean | null>>
      }
  )

/** Only placed links and grouping labels cross from a source adapter to the edition-aware publisher. */
export interface SourceViewLink {
  label: string
  href: string
  groups: readonly string[]
  document?: string
  order: number
}
export interface SourceNavigationView {
  records: CollectionRecord<SourceViewLink | null>[]
}
export type NavigationViewDefinition = readonly NavigationDefinition[] | SourceNavigationView

export function selectSourceView(view: SourceNavigationView, context: Context) {
  const selected = queryCollection(view.records, {
    context,
    filter: (value) => value !== null,
    compare: (a, b) => a!.order - b!.order,
    groupBy: (value) => value!.groups,
  })
  const links = (items: typeof selected.items) =>
    items.map((item) => ({ id: item.id, ...item.value! }))
  return [
    ...selected.groups.map((group) => ({ label: group.key, links: links(group.items) })),
    { label: undefined, links: links(selected.items.filter((item) => !item.value!.groups.length)) },
  ]
}

export type NavigationTransform = (
  tree: readonly NavigationDefinition[],
  context: { readonly view: string; readonly dimensions: Readonly<Context> },
) => readonly NavigationDefinition[]
type NavigationHook = { id: string; navigation?: { transform: NavigationTransform } }

export const nav = {
  auto(
    options: Pick<import("./folder-defaults.js").AutomaticPages, "sort"> = {},
  ): import("./folder-defaults.js").AutomaticPages {
    return { kind: "auto", ...options }
  },
  group(
    label: LocalizedText,
    children: readonly NavigationDefinition[],
    options: NodeOptions & { role?: string; description?: LocalizedText } = {},
  ): NavigationDefinition {
    return { ...options, kind: "group", label, children }
  },
  document(ref: string | Reference, options: NodeOptions = {}): NavigationDefinition {
    return { ...options, kind: "document", ref: typeof ref === "string" ? doc(ref) : ref }
  },
  section(
    ref: string | Reference,
    section: string,
    options: NodeOptions = {},
  ): NavigationDefinition {
    return nav.document({ ...(typeof ref === "string" ? doc(ref) : ref), section }, options)
  },
  collection(collection: string, options: NodeOptions = {}): NavigationDefinition {
    return { ...options, kind: "collection", collection }
  },
  query(
    query: { type: string; where?: Readonly<Record<string, string | number | boolean | null>> },
    options: NodeOptions = {},
  ): NavigationDefinition {
    return { ...options, ...query, kind: "query" }
  },
  link(label: LocalizedText, href: string, options: NodeOptions = {}): NavigationDefinition {
    return { ...options, kind: "link", label, href }
  },
}
export const defineNavigation = (nodes: readonly NavigationDefinition[]) => nodes

/** Expand trusted project definitions once per published edition context. Only data crosses the publication boundary. */
export function compileNavigationViews(
  definitions: Readonly<Record<string, NavigationViewDefinition>> | undefined,
  documents: readonly Document[],
  index: SemanticIndex,
  extensions: readonly NavigationHook[] = [],
  titles?: Readonly<Record<string, LocalizedText>>,
  defaultLocale?: string,
): PublishedNavigation[] {
  const subjects = new Map<string, Document[]>()
  const contexts = new Map<string, Context>()
  for (const page of documents) {
    const { scope, id, dimensions } = page.identity
    const key = scope + "/" + id
    const versions = subjects.get(key)
    if (versions) versions.push(page)
    else subjects.set(key, [page])
    contexts.set(JSON.stringify(Object.entries(dimensions).sort()), dimensions)
  }
  const views: PublishedNavigation[] = []
  const fail = (message: string): never => {
    throw new DocsError("DOCS_NAVIGATION_INVALID", message)
  }
  const directory = !definitions && createDirectoryNavigation(documents)
  const byRoute = new Map(documents.map((page) => [page.route, page]))
  function directoryGroup(node: NavigationNode): NavigationDefinition {
    return nav.group(
      node.label,
      [
        ...node.items.map((item) => {
          const { scope, id } = byRoute.get(item.route)!.identity
          return nav.document(scope + "/" + id)
        }),
        ...node.children.map(directoryGroup),
      ],
      { id: node.scope },
    )
  }
  for (const [name, entries] of Object.entries(definitions ?? { sidebar: [] }))
    for (const context of contexts.values()) {
      const reads = new Map<string, string>()
      const active = new Set<NavigationDefinition>()
      const placements = new Set<string>()
      const readingContext =
        defaultLocale && !context.locale ? { ...context, locale: defaultLocale } : context
      const selected = new Map<string, Document>()
      for (const [subject, versions] of subjects) {
        const result = resolveContext(
          versions.map((page) => ({ context: page.identity.dimensions, page })),
          readingContext,
        )
        if (result.status === "ambiguous") fail("Ambiguous navigation edition of " + subject)
        if (result.status === "exact") selected.set(subject, result.value.page)
      }
      function place(node: NavigationDefinition, parent: string): NavigationPlacement[] {
        if (!["document", "link", "group", "query", "collection"].includes(node.kind))
          return fail("Unknown navigation node.")
        if ("access" in node && node.access !== undefined)
          throw new DocsError(
            "DOCS_ACCESS_UNSUPPORTED",
            "Apply access to the document or collection represented by this navigation item.",
            { field: "site.navigation" },
          )
        if (
          node.context &&
          !Object.entries(node.context).every(([key, value]) => context[key] === value)
        )
          return []
        const title = (label: LocalizedText) =>
          localizedText(label, readingContext.locale, defaultLocale)
        const ref = node.kind === "document" ? node.ref.scope + "/" + node.ref.id : undefined
        const key =
          node.id ??
          (node.kind === "group"
            ? typeof node.label === "string"
              ? node.label
              : Object.values(node.label)[0]
            : node.kind === "document"
              ? ref + (node.ref.section ? "#" + node.ref.section : "")
              : node.kind === "link"
                ? node.href
                : node.kind === "collection"
                  ? node.collection
                  : node.type)
        if (!key) return fail("A navigation placement needs a stable key.")
        const id = parent + "/" + encodeURIComponent(key)
        if (active.has(node)) return fail("Cycle in navigation at " + id)
        if (placements.has(id))
          return fail("Duplicate navigation placement " + id + ". Set a distinct id.")
        placements.add(id)
        if (node.kind === "group") {
          active.add(node)
          const children = node.children.flatMap((child) => place(child, id))
          active.delete(node)
          return [
            {
              id,
              title: title(node.title ?? node.label),
              kind: node.role ?? "group",
              ...(node.description !== undefined && { description: title(node.description) }),
              children,
            },
          ]
        }
        if (node.kind === "link") {
          if (node.href.startsWith("/")) {
            const url = new URL(node.href, "https://docs.invalid")
            const page = url.origin === "https://docs.invalid" && byRoute.get(url.pathname)
            if (
              !page ||
              (url.hash && !pageAnchors(page).includes(decodeURIComponent(url.hash.slice(1))))
            )
              return fail("Unknown local navigation URL: " + node.href)
            return [
              {
                id,
                title: title(node.title ?? node.label),
                kind: "document",
                document: page.key,
                route: node.href,
              },
            ]
          }
          if (
            !URL.canParse(node.href) ||
            !["https:", "http:"].includes(new URL(node.href).protocol)
          )
            return fail("Expected an external HTTP(S) navigation URL: " + node.href)
          return [{ id, title: title(node.title ?? node.label), kind: "link", route: node.href }]
        }
        function link(page: Document, id: string, section?: string): NavigationPlacement {
          const target = section && page.sections.find((item) => item.id === section)
          if (section && !target) return fail("Unknown section " + section + " on " + page.route)
          return {
            id,
            kind: target ? "section" : "document",
            document: page.key,
            title: node.title ? title(node.title) : (target && target.title) || page.title,
            route: page.route + (target ? "#" + target.id : ""),
          }
        }
        if (node.kind === "document") {
          if (!subjects.has(ref!)) return fail("Unknown document " + ref)
          const page = selected.get(ref!)
          return page ? [link(page, id, node.ref.section)] : []
        }
        let pages: Document[]
        if (node.kind === "collection") {
          pages = [...selected.values()].filter(
            (page) => (page.origin?.collection ?? page.binding) === node.collection,
          )
        } else {
          const matches = queryCollection(
            index.entities
              .filter((entity) => entity.type === node.type)
              .flatMap((entity) =>
                entity.variants.map((variant) => ({
                  id: entity.id,
                  context: variant.context,
                  revision: variant.revision,
                  value: variant.data,
                })),
              ),
            {
              context: readingContext,
              filter: (value) =>
                Object.entries(node.where ?? {}).every(
                  ([key, expected]) =>
                    !!value &&
                    typeof value === "object" &&
                    Object.hasOwn(value, key) &&
                    (value as Record<string, unknown>)[key] === expected,
                ),
            },
          )
          const facts = new Set(matches.items.map((item) => item.id))
          for (const item of matches.items) reads.set(item.variant, item.revision)
          pages = [...selected]
            .filter(
              ([subject, page]) =>
                facts.has("document:" + subject) ||
                page.entities?.some((entity) => facts.has(entity.id)) ||
                page.references?.some((reference) => facts.has(reference.object)) ||
                page.sections.some((section) =>
                  section.artifacts.some((artifact) =>
                    artifact.derivedFrom?.some((id) => facts.has(id)),
                  ),
                ),
            )
            .map(([, page]) => page)
        }
        return pages.map((page) =>
          link(page, id + "/" + encodeURIComponent(page.identity.scope + "/" + page.identity.id)),
        )
      }
      let tree: readonly NavigationDefinition[] =
        "records" in entries
          ? selectSourceView(entries, context).flatMap((group) => {
              const nodes = group.links.map((item) => {
                const options = { id: item.id, title: item.label }
                if (item.document) return nav.document(item.document, options)
                return nav.link(item.label, item.href, options)
              })
              return group.label === undefined ? nodes : [nav.group(group.label, nodes)]
            })
          : entries
      if (directory) {
        const page = documents.find((item) => item.identity.dimensions === context)!
        tree = directory
          .for(page, localizedTitles(titles, readingContext.locale, defaultLocale))
          .sections.map(directoryGroup)
      }
      for (const extension of extensions) {
        if (!extension.navigation) continue
        try {
          tree = extension.navigation.transform(structuredClone(tree), {
            view: name,
            dimensions: { ...context },
          })
          if (!Array.isArray(tree)) throw Error("Expected an array of navigation nodes.")
          // Validate each stage before exposing it to another extension. Query reads are recomputed for the final tree.
          tree.forEach((entry) => {
            if (
              !entry ||
              !["document", "link", "group", "query", "collection"].includes(entry.kind)
            )
              throw Error("Unknown navigation node.")
            place(entry, encodeURIComponent(name))
          })
          placements.clear()
          reads.clear()
        } catch (error) {
          throw new DocsError(
            "DOCS_NAVIGATION_TRANSFORM",
            "Navigation transform failed for " +
              name +
              ": " +
              (error instanceof Error ? error.message : String(error)),
            { source: extension.id },
          )
        }
      }
      const nodes = tree.flatMap((entry) => place(entry, encodeURIComponent(name)))
      views.push({
        name,
        context,
        nodes,
        reads: [...reads].map(([variant, revision]) => ({ variant, revision })),
      })
    }
  return views
}
