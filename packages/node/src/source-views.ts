import {
  canonicalJson,
  DocsError,
  documentEntityId,
  editionRoute,
  selectSourceView,
  type SourceNavigationView,
  type RouteStyle,
  type PageInput,
  type Provenance,
} from "@docs-sdk-dev/core"
import { resolveContext } from "@docs-sdk-dev/reader"
import type {
  ComposedViewDefinition,
  SourceCollection,
  SourceInstance,
  SourceViewDefinition,
} from "@docs-sdk-dev/core/authoring"
import { localizedText, variantId } from "@docs-sdk-dev/reader"
import { matchesFields } from "@docs-sdk-dev/reader/collection"
import type { ComposedView, PageView, SourceView } from "./config.js"
import type { sourceSession } from "./source-session.js"

export function isSourceView(value: unknown): value is SourceViewDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    (!("id" in value) || value.id === undefined || typeof value.id === "string") &&
    "from" in value &&
    (typeof value.from === "function" ||
      (typeof value.from === "object" &&
        value.from !== null &&
        "from" in value.from &&
        (typeof value.from.from === "function" ||
          (Array.isArray(value.from.from) &&
            value.from.from.every((source) => typeof source === "function")))))
  )
}

export function isComposedView(value: unknown): value is ComposedViewDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    (!("id" in value) || value.id === undefined || typeof value.id === "string") &&
    "content" in value &&
    Array.isArray(value.content)
  )
}

export function isPageView(value: unknown): value is PageView {
  return (
    typeof value === "object" &&
    value !== null &&
    "file" in value &&
    typeof value.file === "string" &&
    "view" in value
  )
}

export function bindPageViews(
  pages: readonly PageInput[],
  views: readonly PageView[],
  files: ReadonlyMap<string, { git?: unknown }>,
  receipts?: ReadonlyMap<string, readonly Provenance[]>,
) {
  const bindings = new Map<string, PageView["view"]>()
  for (const { file, view } of views) {
    if (bindings.has(file))
      throw new DocsError("DOCS_VIEW_INVALID", "Each source file can have one native view.", {
        source: file,
      })
    if (!pages.some((page) => page.file === file))
      throw new DocsError("DOCS_VIEW_INVALID", "The native view has no matching authored page.", {
        source: file,
      })
    bindings.set(file, view)
  }
  return pages.map((page) => {
    const binding = bindings.get(page.file)
    if (binding && page.nativeView)
      throw new DocsError("DOCS_VIEW_INVALID", "The page already defines a native view.", {
        source: page.file,
      })
    const view = page.nativeView ?? (binding && { ...binding, semantic: true })
    if (!view) return page
    if (
      typeof view.module !== "string" ||
      !/\.tsx?$/.test(view.module) ||
      !files.has(view.module) ||
      files.get(view.module)?.git ||
      /^(?:public|dist|node_modules)\//.test(view.module)
    )
      throw new DocsError(
        "DOCS_VIEW_INVALID",
        "Use a captured, trusted project TS/TSX module for the native view.",
        { source: page.file },
      )
    if (
      (view.layout !== undefined &&
        view.layout !== false &&
        !["docs", "full", "custom"].includes(view.layout)) ||
      (view.interactive !== undefined && typeof view.interactive !== "boolean")
    )
      throw new DocsError(
        "DOCS_VIEW_INVALID",
        "Use a supported layout and a boolean activation flag for the native view.",
        { source: page.file },
      )
    const known = new Set(page.provenance?.map((item) => item.source))
    const dependencies = receipts?.get(view.module)?.filter((item) => !known.has(item.source)) ?? []
    return {
      ...page,
      nativeView: view,
      ...(dependencies.length && { provenance: [...(page.provenance ?? []), ...dependencies] }),
    }
  })
}

export function viewPage(view: ComposedView, source: string): PageInput {
  const namespace = view.id.split("/")
  const id = namespace.pop()!
  return {
    id,
    scope: view.scope ?? ["views", ...namespace].join("/"),
    ...(view.dimensionDefinitions && { dimensionDefinitions: view.dimensionDefinitions }),
    title: view.title ?? view.id,
    ...(view.metadata && { metadata: view.metadata }),
    ...(view.meta && { meta: view.meta }),
    ...(view.showMetadata && { showMetadata: view.showMetadata }),
    ...(view.derivedFrom !== undefined && { derivedFrom: view.derivedFrom }),
    file: source,
    parts: view.content,
    dimensions: view.dimensions,
    placementRoute: view.route,
    ...(view.view && { nativeView: { ...view.view, semantic: true } }),
    ...(view.access !== undefined && { access: view.access }),
  }
}

/** Retain the source's document identity when the same source is placed in multiple views. */
export function viewCollections(
  views: readonly SourceView[],
  configured: readonly SourceCollection<any>[],
) {
  const scopes = new Map<SourceInstance<any>, string>()
  for (const collection of configured) {
    for (const source of typeof collection.from === "function"
      ? [collection.from]
      : collection.from)
      if (!scopes.has(source)) scopes.set(source, collection.scope ?? collection.id)
  }
  return views.map((view) => {
    const parent = typeof view.from === "function" ? undefined : view.from
    const source = typeof view.from === "function" ? view.from : undefined
    const scope = parent
      ? (parent.scope ?? parent.id)
      : (scopes.get(source!) ?? source!.documentScope ?? source!.sourceId ?? "docs")
    if (source) scopes.set(source, scope)
    const base = parent?.where
    const where =
      base && view.where
        ? (data: Record<string, unknown>) =>
            (typeof base === "function" ? base(data) : matchesFields(data, base)) &&
            matchesFields(data, view.where!)
        : (view.where ?? base)
    return {
      ...parent,
      id: "view/" + view.id,
      scope,
      from: parent?.from ?? source!,
      where,
      sortBy: view.sortBy ?? parent?.sortBy,
    }
  })
}

export async function placeSourceViews(
  session: ReturnType<typeof sourceSession>,
  views: readonly SourceView[],
  placements: readonly SourceCollection<any>[],
  direct: Awaited<ReturnType<typeof session.collect>>,
  standalone: typeof direct,
  sources: ReadonlyMap<SourceView, string>,
  style: RouteStyle,
  defaultLocale?: string,
  localeKey = "locale",
) {
  const navigation: Record<string, SourceNavigationView> = Object.create(null)
  const key = (page: PageInput) => canonicalJson([page.scope, page.id, page.dimensions ?? {}])
  const pages = new Map(direct.pages.map((page) => [key(page), page]))
  function merge(output: typeof direct) {
    for (const page of output.pages) {
      const identity = key(page)
      const prior = pages.get(identity)
      if (prior && canonicalJson(prior) !== canonicalJson(page))
        throw new DocsError(
          "DOCS_SOURCE_CONFLICT",
          "Different view sources claim the same document.",
          { source: page.file },
        )
      if (!prior) {
        pages.set(identity, page)
        direct.pages.push(page)
      }
    }
    for (const [path, bytes] of output.assets) {
      const previous = direct.assets.get(path)
      if (previous && !Buffer.from(previous).equals(bytes))
        throw new DocsError("DOCS_SOURCE_ASSET", "Conflicting source view asset.", { source: path })
      direct.assets.set(path, bytes)
    }
    for (const [path, rules] of output.assetAccess)
      direct.assetAccess.set(path, [...(direct.assetAccess.get(path) ?? []), ...rules])
    direct.entities.push(...output.entities)
  }
  merge(standalone)
  for (const [i, placement] of placements.entries()) {
    const view = views[i]!
    merge(await session.collect([placement]))
    const records: SourceNavigationView["records"] = []
    const sourcesByRecord = new Map<
      string,
      { context: Record<string, string>; dependencies: string[] }[]
    >()
    const contexts = new Map<string, Record<string, string>>()
    const parent = typeof view.from === "function" ? undefined : view.from
    const all = await session.select({ ...placement, where: parent?.where })
    for (const record of all) {
      const page = placement.template ? undefined : record.document
      const context = page?.dimensions ?? record.dimensions ?? {}
      contexts.set(canonicalJson(context), context)
      const identity = {
        scope: page?.scope ?? placement.scope ?? placement.id,
        id: page?.id ?? record.id,
        dimensions: context,
      }
      const ref = identity.scope + "/" + identity.id
      const selected = !view.where || matchesFields(record.data, view.where)
      const groups = selected && view.groupBy ? record.data?.[view.groupBy] : []
      if (
        !(typeof groups === "string"
          ? groups.length
          : Array.isArray(groups) &&
            groups.every((label) => typeof label === "string" && label.length))
      )
        throw new DocsError("DOCS_SOURCE_INVALID", "A grouping field must supply text labels.", {
          source: sources.get(view),
          field: view.groupBy,
        })
      const custom =
        selected && view.link
          ? view.link({ id: record.id, value: record.data, variant: variantId(record.id, context) })
          : undefined
      if (
        selected &&
        view.link &&
        (!custom ||
          typeof custom.title !== "string" ||
          !custom.title.trim() ||
          typeof custom.href !== "string" ||
          !custom.href)
      )
        throw new DocsError(
          "DOCS_NAVIGATION_INVALID",
          "Expected a query link with a title and URL.",
          { source: sources.get(view) },
        )
      const item =
        selected && (custom || page || placement.template)
          ? {
              href:
                custom?.href ??
                editionRoute(
                  identity,
                  (page ? page.slug : record.slug) ?? identity.id,
                  style,
                  page?.placementRoute,
                ),
              label: custom?.title ?? page?.title ?? record.title,
              groups: typeof groups === "string" ? [groups] : groups,
              ...(!custom && { document: ref }),
              order: placement.sortBy ? records.length : 0,
            }
          : null
      if (item) {
        const path = sources.get(view)!
        const protectedRecord =
          session.recordRules(record, path).length ||
          Object.keys(page?.sectionAccess ?? {}).length ||
          page?.text?.includes(":::restricted") ||
          page?.content?.blocks.some((block) => block.access !== undefined)
        if (protectedRecord) {
          const dependencies =
            page || placement.template
              ? [documentEntityId(identity)]
              : record.entities?.length
                ? record.entities.map((fact) => fact.id)
                : ["record:" + record.originScope + "/" + record.id]
          const editions = sourcesByRecord.get(ref) ?? []
          editions.push({ context, dependencies })
          sourcesByRecord.set(ref, editions)
        }
      }
      records.push({ id: ref, context, value: item, revision: canonicalJson(item) })
    }
    const prepared = (navigation[view.id] = { records })
    if (view.route !== undefined) {
      if (!contexts.size) contexts.set("{}", {})
      for (const dimensions of contexts.values()) {
        const blocks: import("@docs-sdk-dev/reader/content-schema").LiteralBlock[] = []
        const derivedFrom = new Set<string>()
        for (const group of selectSourceView(prepared, dimensions)) {
          if (group.label !== undefined)
            blocks.push({
              type: "heading",
              depth: 2,
              children: [{ type: "text", value: group.label }],
            })
          if (group.links.length)
            blocks.push({
              type: "list",
              ordered: false,
              items: group.links.map((item) => ({
                blocks: [
                  {
                    type: "paragraph",
                    children: [
                      {
                        type: "link",
                        url: item.href,
                        children: [{ type: "text", value: item.label }],
                      },
                    ],
                  },
                ],
              })),
            })
          for (const item of group.links) {
            const matched = resolveContext(sourcesByRecord.get(item.id) ?? [], dimensions)
            if (matched.status === "exact")
              for (const source of matched.value.dependencies) derivedFrom.add(source)
          }
        }
        direct.pages.push(
          viewPage(
            {
              id: view.id,
              title:
                view.title === undefined
                  ? undefined
                  : localizedText(view.title, dimensions[localeKey], defaultLocale),
              route: view.route,
              dimensions,
              dimensionDefinitions: view.dimensionDefinitions,
              content: [
                {
                  schemaVersion: 1,
                  blocks,
                  ...(derivedFrom.size && { derivedFrom: [...derivedFrom] }),
                },
              ],
            },
            sources.get(view)!,
          ),
        )
      }
    }
  }
  return views.length ? navigation : undefined
}
