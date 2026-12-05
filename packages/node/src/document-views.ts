import {
  DocsError,
  documentEntityId,
  type Document,
  type EditionPolicy,
  type PageInput,
} from "@docs-sdk-dev/core"
import type {
  DocumentCollection,
  DocumentQuery,
  DocumentViewDefinition,
  DocumentQueryRow,
} from "@docs-sdk-dev/core/authoring"
import {
  canonicalJson,
  dimensionValueIds,
  localeDimension,
  localizedText,
  scopeLabel,
  type LocalizedText,
} from "@docs-sdk-dev/reader"
import { matchesFields, queryCollection } from "@docs-sdk-dev/reader/collection"
import type { Inline, LiteralBlock } from "@docs-sdk-dev/reader/content-schema"
import { viewPage } from "./source-views.js"

export type LocatedDocumentView = DocumentViewDefinition & { id: string; file: string }

function isDocumentQuery(value: unknown): value is DocumentQuery {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "documents" &&
    "scope" in value &&
    typeof value.scope === "string"
  )
}

export function isDocumentCollection(value: unknown): value is DocumentCollection {
  return (
    typeof value === "object" && value !== null && "from" in value && isDocumentQuery(value.from)
  )
}

export function isDocumentView(value: unknown): value is DocumentViewDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    "from" in value &&
    (isDocumentQuery(value.from) || isDocumentCollection(value.from)) &&
    "route" in value &&
    typeof value.route === "string"
  )
}

function documentSelection(from: DocumentViewDefinition["from"]): DocumentQuery {
  return isDocumentCollection(from) ? from.from : from
}

function includesScope(query: DocumentQuery, scope: string) {
  if (scope === query.scope) return !query.descendantsOnly
  return query.recursive && (!query.scope || scope.startsWith(query.scope + "/"))
}

export function orderDocumentViews(views: readonly LocatedDocumentView[]) {
  const ordered = new Set<LocatedDocumentView>()
  const active = new Set<LocatedDocumentView>()
  function visit(view: LocatedDocumentView) {
    if (ordered.has(view)) return
    if (active.has(view))
      throw new DocsError(
        "DOCS_QUERY_CYCLE",
        "Document view cycle: " + [...active, view].map(({ id }) => id).join(" → "),
        { source: view.file },
      )
    active.add(view)
    const query = documentSelection(view.from)
    for (const other of views) {
      const scope = other.scope ?? ["views", ...other.id.split("/").slice(0, -1)].join("/")
      if (includesScope(query, scope) && !query.references && !query.collection) visit(other)
    }
    active.delete(view)
    ordered.add(view)
  }
  for (const view of views) visit(view)
  return ordered
}

export function documentViewPages(
  views: readonly LocatedDocumentView[],
  documents: readonly Document[],
  titles: Readonly<Record<string, LocalizedText>>,
  policy: EditionPolicy,
): PageInput[] {
  const localeKey = localeDimension(policy)
  const locales = dimensionValueIds(policy.axes?.[localeKey]?.values ?? [])
  return views.flatMap((view) => {
    const { file, where } = view
    const collection = isDocumentCollection(view.from) ? view.from : undefined
    const from = documentSelection(view.from)
    const sortBy = view.sortBy ?? collection?.sortBy
    const groupBy = view.groupBy ?? collection?.groupBy
    const prefix = from.scope ? from.scope + "/" : ""
    const records = documents.flatMap((document) => {
      const { scope, dimensions } = document.identity
      if (!includesScope(from, scope)) return []
      if (from.collection && document.origin?.collection !== from.collection) return []
      if (from.references && !document.references?.some(({ object }) => object === from.references))
        return []
      const directory = scope.slice(prefix.length).split("/")[0] ?? ""
      const folder = directory ? prefix + directory : from.scope
      const group = localizedText(
        from.groupLabels?.[directory] ?? titles[folder] ?? scopeLabel(folder),
        dimensions[localeKey],
        policy.defaultLocale,
      )
      const id = documentEntityId(document.identity)
      const value: DocumentQueryRow = {
        id,
        scope,
        route: document.route,
        title: document.title,
        description: document.description ?? "",
        dimensions,
        group,
        meta: document.meta ?? {},
      }
      return [
        {
          id,
          context: dimensions,
          revision: canonicalJson(value),
          value,
          provenance: document.provenance,
        },
      ]
    })
    const contexts = new Map(records.map(({ context }) => [canonicalJson(context), context]))
    for (const locale of locales) {
      const context = { [localeKey]: locale }
      contexts.set(canonicalJson(context), context)
    }
    if (!contexts.size) contexts.set("{}", {})
    return [...contexts.values()].map((dimensions) => {
      const selection = queryCollection(records, {
        context: dimensions,
        filter: (row) =>
          (!collection?.where || matchesFields(row, collection.where)) &&
          (!where || matchesFields(row, where)),
        compare:
          sortBy &&
          ((a, b) => {
            const left = a[sortBy]
            const right = b[sortBy]
            return left < right ? -1 : left > right ? 1 : 0
          }),
        groupBy: groupBy && ((row) => row[groupBy]),
      })
      const groups = groupBy ? selection.groups : [{ key: "", items: selection.items }]
      const text = (value: LocalizedText) =>
        localizedText(value, dimensions[localeKey], policy.defaultLocale)
      const blocks: LiteralBlock[] = []
      if (view.introduction) {
        const introduction = text(view.introduction)
        if (introduction) blocks.push({ type: "markdown", value: introduction })
      }
      function link(value: DocumentQueryRow): Inline {
        const label = view.label?.(value) ?? value.title
        if (!label.trim())
          throw new DocsError("DOCS_QUERY_SOURCE", "A document view label must contain text.", {
            source: file,
          })
        return {
          type: "link",
          url: value.route,
          children: [
            view.table?.code ? { type: "code", value: label } : { type: "text", value: label },
          ],
        }
      }
      for (const { key, items } of groups) {
        if (key)
          blocks.push({ type: "heading", depth: 2, children: [{ type: "text", value: key }] })
        if (!items.length) continue
        if (view.table) {
          blocks.push({
            type: "table",
            align: [null],
            rows: [
              [[{ type: "text", value: text(view.table.heading) }]],
              ...items.map(({ value }) => [[link(value)]]),
            ],
          })
        } else {
          blocks.push({
            type: "list",
            ordered: false,
            items: items.map(({ value }) => ({
              blocks: [{ type: "paragraph", children: [link(value)] }],
            })),
          })
        }
      }
      return {
        ...viewPage(
          {
            id: view.id,
            scope: view.scope,
            route: view.route,
            dimensions,
            dimensionDefinitions: view.dimensionDefinitions,
            title: view.title && text(view.title),
            content: [
              { schemaVersion: 1, blocks, derivedFrom: selection.items.map(({ id }) => id) },
            ],
          },
          file,
        ),
        description: view.description && text(view.description),
      }
    })
  })
}
