import {
  createDirectoryNavigation,
  trimNavigationSeparators,
  all,
  conditionReferences,
  matchesCondition,
  type Condition,
  localizedTitles,
  scopeLabel,
  type NavigationNode,
  doc,
  DocsError,
  resolveContext,
  type Context,
  type PublishedNavigation,
  type NavigationPlacement,
  type NavigationPresentation,
  type SemanticIndex,
} from "@docs-sdk-dev/reader"
import { queryCollection, type CollectionRecord } from "@docs-sdk-dev/reader/collection"
import { pageAnchors } from "./outputs.js"
import type { AutomaticPages } from "./folder-defaults.js"
import type { Document } from "./model.js"
import { localizedText, type LocalizedText } from "./navigation.js"

type Reference = ReturnType<typeof doc>
type NodeOptions = {
  id?: string
  title?: LocalizedText
  context?: Context
  when?: Condition
  /** Name passed to the host's navigation icon renderer. */
  icon?: string
}
type GroupOptions = NodeOptions & {
  role?: string
  description?: LocalizedText
  presentation?: NavigationPresentation
  defaultOpen?: boolean
  collapsible?: boolean
}
type DirectoryOptions = GroupOptions & {
  /** Place a folder landing page ahead of its other children. */
  index?: string | Reference
  /** Place automatic descendant pages directly inside this directory placement. */
  flatten?: boolean
  /** Omit automatic page IDs or subdirectories, relative to the selected directory. */
  exclude?: readonly string[]
  /** Label each automatic subfolder with the title of its `index` document when folder metadata has no title. */
  indexTitles?: boolean
  children?: readonly (NavigationDefinition | AutomaticPages)[]
}
export type NavigationDefinition = NodeOptions &
  (
    | (GroupOptions & {
        kind: "group"
        label: LocalizedText
        children: readonly NavigationDefinition[]
      })
    | (DirectoryOptions & { kind: "directory"; path: string })
    | {
        kind: "document"
        ref: Reference
        /** A heading or other anchor on the document, resolved in each edition that publishes it. */
        anchor?: string
        /** Omit the document placement when the page opts out of navigation. */
        omitWhenHidden?: boolean
      }
    | { kind: "link"; href: string; label: LocalizedText }
    | { kind: "separator"; label?: LocalizedText }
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
type NavigationHook = { id: string; navigation?: { transform?: NavigationTransform } }
const placementKinds = new Set([
  "document",
  "link",
  "group",
  "directory",
  "query",
  "collection",
  "separator",
])

export function isNavigationDefinition(value: unknown): value is NavigationDefinition {
  return (
    !!value &&
    typeof value === "object" &&
    "kind" in value &&
    typeof value.kind === "string" &&
    placementKinds.has(value.kind)
  )
}

export const nav = {
  auto(options: Pick<AutomaticPages, "sort"> = {}): AutomaticPages {
    return { kind: "auto", ...options }
  },
  group(
    label: LocalizedText,
    children: readonly NavigationDefinition[],
    options: GroupOptions = {},
  ): NavigationDefinition {
    return { ...options, kind: "group", label, children }
  },
  directory(path: string, options: DirectoryOptions = {}): NavigationDefinition {
    return { ...options, kind: "directory", path }
  },
  separator(label?: LocalizedText, options: NodeOptions = {}): NavigationDefinition {
    return { ...options, kind: "separator", label }
  },
  /** Place a document by identity. `"guide/setup#install"` links to that anchor in the reader's edition. */
  document(ref: string | Reference, options: NodeOptions = {}): NavigationDefinition {
    if (typeof ref !== "string") return { ...options, kind: "document", ref }
    const hash = ref.indexOf("#")
    if (hash < 0) return { ...options, kind: "document", ref: doc(ref) }
    return {
      ...options,
      kind: "document",
      ref: doc(ref.slice(0, hash)),
      anchor: ref.slice(hash + 1),
    }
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
  localeKey = "locale",
  viewSources?: Readonly<Record<string, string>>,
): PublishedNavigation[] {
  const subjects = new Map<string, Document[]>()
  const contexts = new Map<string, Context>()
  const directoryOf = (page: Document) => page.navigationDirectory ?? page.identity.scope
  for (const page of documents) {
    const { scope, id, dimensions } = page.identity
    const key = scope + "/" + id
    const versions = subjects.get(key)
    if (versions) versions.push(page)
    else subjects.set(key, [page])
    contexts.set(JSON.stringify(Object.entries(dimensions).sort()), dimensions)
  }
  const views: PublishedNavigation[] = []
  let knownDirectories: Set<string> | undefined
  function hasDirectory(path: string) {
    if (!knownDirectories) {
      knownDirectories = new Set(documents.length ? ["."] : [])
      for (const page of documents) {
        let directory = directoryOf(page)
        while (directory && !knownDirectories.has(directory)) {
          knownDirectories.add(directory)
          directory = directory.slice(0, Math.max(0, directory.lastIndexOf("/")))
        }
      }
    }
    return knownDirectories.has(path)
  }
  if (!contexts.size && definitions) contexts.set("[]", {})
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
      const fail = (message: string): never => {
        throw new DocsError("DOCS_NAVIGATION_INVALID", message, {
          source: viewSources?.[name],
          field: name,
        })
      }
      const reads = new Map<string, string>()
      const active = new Set<NavigationDefinition>()
      const placements = new Set<string>()
      const readingContext =
        defaultLocale && !context[localeKey] ? { ...context, [localeKey]: defaultLocale } : context
      const locale = readingContext[localeKey]
      const title = (label: LocalizedText) => localizedText(label, locale, defaultLocale)
      const selected = new Map<string, Document>()
      for (const [subject, versions] of subjects) {
        const result = resolveContext(
          versions.map((page) => ({ context: page.identity.dimensions, page })),
          readingContext,
        )
        if (result.status === "ambiguous") fail("Ambiguous navigation edition of " + subject)
        if (result.status === "exact") selected.set(subject, result.value.page)
      }
      let directoryIndex:
        | {
            sections: ReadonlyMap<string, NavigationNode>
            rank: ReadonlyMap<string, number>
          }
        | undefined
      function directoryNodes() {
        if (directoryIndex) return directoryIndex
        const editionPages = [...selected.values()]
        const sections = new Map<string, NavigationNode>()
        const rank = new Map(editionPages.map((page, index) => [page.key, index]))
        function visit(node: NavigationNode) {
          sections.set(node.scope, node)
          node.children.forEach(visit)
        }
        const current = editionPages[0]
        if (current)
          createDirectoryNavigation(editionPages, directoryOf)
            .for(current, localizedTitles(titles, locale, defaultLocale))
            .sections.forEach(visit)
        return (directoryIndex = { sections, rank })
      }
      type RankedNode = { node: NavigationDefinition; rank: number; path: string; title: string }
      function automaticChildren(
        directory: DirectoryOptions & { path: string },
        auto: AutomaticPages,
        claimed: ReadonlySet<string>,
      ) {
        const { path, flatten, exclude, indexTitles } = directory
        const { sections, rank } = directoryNodes()
        const relative = (item: string) => (path === "." ? item : item.slice(path.length + 1))
        const excluded = (item: string) => exclude?.includes(relative(item)) ?? false
        function children(folder: NavigationNode): RankedNode[] {
          return [
            ...folder.items.flatMap((item) => {
              const page = byRoute.get(item.route)!
              const { scope, id } = page.identity
              const path = [folder.scope, id].filter(Boolean).join("/")
              if (claimed.has(page.key) || excluded(path)) return []
              return [
                {
                  node: nav.document(
                    scope + "/" + id,
                    flatten ? { id: relative(path) } : undefined,
                  ),
                  rank: rank.get(page.key)!,
                  path: flatten ? relative(path) : id,
                  title: page.title,
                },
              ]
            }),
            ...folder.children.flatMap(subdirectory),
          ].sort((a, b) => a.rank - b.rank)
        }
        function subdirectory(folder: NavigationNode): RankedNode[] {
          if (excluded(folder.scope)) return []
          const items = children(folder)
          if (flatten || !items.length) return items
          const id = folder.scope.split("/").at(-1)!
          const index =
            indexTitles && folder.label === scopeLabel(folder.scope)
              ? folder.items
                  .map((item) => byRoute.get(item.route)!)
                  .find((page) => page.identity.id === "index")
              : undefined
          const label = index?.title ?? folder.label
          return [
            {
              node: nav.group(
                label,
                items.map(({ node }) => node),
                { id },
              ),
              rank: items[0]!.rank,
              path: id,
              title: label,
            },
          ]
        }
        const folder = sections.get(path)
        const items =
          path === "."
            ? [...sections.values()]
                .filter(({ scope }) => !scope.includes("/"))
                .flatMap((folder) => (folder.scope ? subdirectory(folder) : children(folder)))
                .sort((a, b) => a.rank - b.rank)
            : folder
              ? children(folder)
              : []
        const sort = auto.sort
        if (sort === "path" || sort === "title")
          items.sort((a, b) => (a[sort] < b[sort] ? -1 : a[sort] > b[sort] ? 1 : a.rank - b.rank))
        else if (sort !== undefined && sort !== "order")
          return fail("Unknown automatic navigation sort: " + sort)
        return items.map(({ node }) => node)
      }
      function place(node: NavigationDefinition, parent: string): NavigationPlacement[] {
        const output = placeDefinition(node, parent)
        return node.when === undefined && node.icon === undefined
          ? output
          : output.map((item) => ({
              ...item,
              ...(node.when !== undefined && {
                when: item.when ? all(item.when, node.when) : node.when,
              }),
              ...(node.icon !== undefined && { icon: node.icon }),
            }))
      }
      function placeDefinition(node: NavigationDefinition, parent: string): NavigationPlacement[] {
        if (!isNavigationDefinition(node)) return fail("Unknown navigation node.")
        if ("access" in node && node.access !== undefined)
          throw new DocsError(
            "DOCS_ACCESS_UNSUPPORTED",
            "Apply access to the document or collection represented by this navigation item.",
            { field: "site.navigation" },
          )
        if (!matchesCondition(node.context, context)) return []
        conditionReferences(node.when, fail, () => {})
        if (
          node.icon !== undefined &&
          (typeof node.icon !== "string" || !/^[a-zA-Z0-9][\w.-]*$/.test(node.icon))
        )
          return fail("Expected a named navigation icon.")
        if (node.kind === "group" || node.kind === "directory") {
          if (node.role === "separator") return fail("Use a separator node for separators.")
          if (
            (node.defaultOpen !== undefined && typeof node.defaultOpen !== "boolean") ||
            (node.collapsible !== undefined && typeof node.collapsible !== "boolean")
          )
            return fail("Expected boolean navigation folder disclosure settings.")
        }
        if (node.kind === "group" && !Array.isArray(node.children))
          return fail("Expected an array of navigation group children.")
        if (node.kind === "directory") {
          if (typeof node.path !== "string") return fail("Expected a navigation directory path.")
          if (node.children !== undefined && !Array.isArray(node.children))
            return fail("Expected an array of navigation directory children.")
          if (node.flatten !== undefined && typeof node.flatten !== "boolean")
            return fail("Expected a boolean navigation directory flatten setting.")
          if (node.indexTitles !== undefined && typeof node.indexTitles !== "boolean")
            return fail("Expected a boolean navigation directory indexTitles setting.")
          if (
            node.exclude !== undefined &&
            (!Array.isArray(node.exclude) ||
              node.exclude.some(
                (path) =>
                  typeof path !== "string" ||
                  !/^[^/]+(?:\/[^/]+)*$/.test(path) ||
                  path.split("/").some((part) => part === "." || part === ".."),
              ))
          )
            return fail(
              "Expected a list of relative navigation page IDs or subdirectories to exclude.",
            )
        }
        if (
          node.kind === "document" &&
          (!node.ref || typeof node.ref.scope !== "string" || typeof node.ref.id !== "string")
        )
          return fail("Expected a document reference with scope and id.")
        if (
          node.kind === "document" &&
          node.anchor !== undefined &&
          (typeof node.anchor !== "string" || !node.anchor || node.ref.section !== undefined)
        )
          return fail("Expected either a document section or a non-empty anchor.")
        if (node.kind === "link" && typeof node.href !== "string")
          return fail("Expected a navigation link URL.")
        const ref = node.kind === "document" ? node.ref.scope + "/" + node.ref.id : undefined
        const key =
          node.id ??
          (node.kind === "group" || node.kind === "separator"
            ? typeof node.label === "string"
              ? node.label
              : Object.values(node.label ?? {})[0]
            : node.kind === "directory"
              ? node.path.split("/").at(-1)
              : node.kind === "document"
                ? ref +
                  (node.ref.section ? "#" + node.ref.section : "") +
                  (node.anchor ? "#" + node.anchor : "")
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
        if (node.kind === "separator")
          return [
            { id, kind: "separator", title: node.label === undefined ? "" : title(node.label) },
          ]
        if (node.kind === "group" || node.kind === "directory") {
          active.add(node)
          let children: NavigationPlacement[]
          let label: LocalizedText
          if (node.kind === "group") {
            children = node.children.flatMap((child) => place(child, id))
            label = node.label
          } else {
            if (!hasDirectory(node.path)) return fail("Unknown navigation directory: " + node.path)
            const entries = node.children ?? [nav.auto()]
            if (
              node.index !== undefined &&
              typeof node.index !== "string" &&
              (!node.index ||
                typeof node.index.scope !== "string" ||
                typeof node.index.id !== "string")
            )
              return fail("Expected a document reference for the folder index.")
            const index =
              node.index === undefined ? [] : place(nav.document(node.index, { id: "index" }), id)
            if (entries.filter((entry) => entry?.kind === "auto").length > 1)
              return fail("A navigation directory accepts one automatic segment: " + node.path)
            const segments = entries.map((entry) =>
              entry?.kind === "auto"
                ? entry
                : { kind: "explicit" as const, nodes: place(entry, id) },
            )
            const claimed = new Set<string>()
            function claim(nodes: readonly NavigationPlacement[]) {
              for (const child of nodes) {
                if (child.document && !child.route?.includes("#")) claimed.add(child.document)
                if (child.children) claim(child.children)
              }
            }
            claim(index)
            for (const segment of segments) if (segment.kind === "explicit") claim(segment.nodes)
            children = [
              ...index,
              ...segments.flatMap((segment) =>
                segment.kind === "explicit"
                  ? segment.nodes
                  : automaticChildren(node, segment, claimed).flatMap((child) => place(child, id)),
              ),
            ]
            label =
              (titles && Object.hasOwn(titles, node.path) && titles[node.path]) ||
              (node.path === "." ? "Pages" : scopeLabel(node.path))
          }
          active.delete(node)
          children = trimNavigationSeparators(children)
          if (node.kind === "directory" && !children.length) return []
          const presentation = node.presentation
          if (
            presentation !== undefined &&
            (!presentation ||
              typeof presentation !== "object" ||
              Array.isArray(presentation) ||
              Object.keys(presentation).some(
                (field) => !["theme", "toc", "sidebar", "outlineActions"].includes(field),
              ) ||
              (presentation.theme != null &&
                (typeof presentation.theme !== "string" ||
                  !/^[a-z0-9][a-z0-9.-]*$/.test(presentation.theme))) ||
              (presentation.toc !== undefined && typeof presentation.toc !== "boolean") ||
              (presentation.outlineActions !== undefined &&
                typeof presentation.outlineActions !== "boolean") ||
              (presentation.sidebar !== undefined &&
                presentation.sidebar !== false &&
                (typeof presentation.sidebar !== "string" || !presentation.sidebar.trim())))
          )
            return fail(
              "Use a named theme, a named sidebar, or a boolean outline setting on a navigation group.",
            )
          return [
            {
              id,
              title: title(node.title ?? label),
              kind: node.role ?? "group",
              ...(node.description !== undefined && { description: title(node.description) }),
              ...(presentation && { presentation }),
              ...(node.defaultOpen !== undefined && { defaultOpen: node.defaultOpen }),
              ...(node.collapsible !== undefined && { collapsible: node.collapsible }),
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
                ...(page.availability && { availability: page.availability }),
                ...(page.when && { when: page.when }),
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
        function link(
          page: Document,
          id: string,
          section?: string,
          anchor?: string,
        ): NavigationPlacement {
          const target =
            (section ?? anchor) && page.sections.find((item) => item.id === (section ?? anchor))
          if (section && !target) return fail("Unknown section " + section + " on " + page.route)
          if (anchor !== undefined && !pageAnchors(page).includes(anchor))
            return fail("Unknown anchor #" + anchor + " on " + page.route)
          const heading =
            anchor &&
            page.sections
              .flatMap((item) => item.artifacts.flatMap((artifact) => artifact.headings ?? []))
              .find((item) => item.id === anchor)?.text
          return {
            id,
            kind: target ? "section" : "document",
            document: page.key,
            ...(page.availability && { availability: page.availability }),
            ...(page.when && { when: page.when }),
            title: node.title
              ? title(node.title)
              : (target && target.title) || heading || page.title,
            route: page.route + (target ? "#" + target.id : anchor ? "#" + anchor : ""),
          }
        }
        if (node.kind === "document") {
          if (!subjects.has(ref!)) return fail("Unknown document " + ref)
          const page = selected.get(ref!)
          return page && !(node.omitWhenHidden && page.navigationHidden)
            ? [link(page, id, node.ref.section, node.anchor)]
            : []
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
          .for(page, localizedTitles(titles, locale, defaultLocale))
          .sections.map(directoryGroup)
      }
      for (const extension of extensions) {
        if (!extension.navigation?.transform) continue
        try {
          tree = extension.navigation.transform(structuredClone(tree), {
            view: name,
            dimensions: { ...context },
          })
          if (!Array.isArray(tree)) throw Error("Expected an array of navigation nodes.")
          // Validate each stage before exposing it to another extension. Query reads are recomputed for the final tree.
          tree.forEach((entry) => {
            if (!isNavigationDefinition(entry)) throw Error("Unknown navigation node.")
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
      const nodes = trimNavigationSeparators(
        tree.flatMap((entry) => place(entry, encodeURIComponent(name))),
      )
      if (!documents.length) continue
      views.push({
        name,
        context,
        nodes,
        reads: [...reads].map(([variant, revision]) => ({ variant, revision })),
      })
    }
  return views
}

/** Placement IDs that have the declared role and a usable entry route in any visible edition. */
export function navigationChoiceIds(
  views: readonly PublishedNavigation[] | undefined,
  { view, role }: { view: string; role: string },
) {
  const ids = new Set<string>()
  function visit(node: NavigationPlacement): boolean {
    let reachable = !!node.route
    for (const child of node.children ?? []) reachable = visit(child) || reachable
    if (reachable && node.children && node.kind === role) ids.add(node.id)
    return reachable
  }
  for (const published of views ?? []) if (published.name === view) published.nodes.forEach(visit)
  return ids
}
