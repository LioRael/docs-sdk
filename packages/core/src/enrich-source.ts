import type { SourceContext } from "./source.js"
import { defineSource } from "./source.js"
import { canonicalJson } from "./semantic.js"
import { DocsError, type Provenance } from "./model.js"
import type { SourceInstance, SourceRecord } from "./source.js"

type Enriched<Data, Extra, Field extends string, Many extends boolean> = Data & {
  [K in Field]?: Many extends true ? readonly Extra[] : Extra
}

/** Join by source-owned identity or an explicit key, within the same edition. Each joined field keeps its own provenance. */
export function enrichSource<
  Base extends object,
  Extra extends object,
  Field extends string,
  Many extends boolean = false,
>(
  base: SourceInstance<Base>,
  join: {
    as: Field
    from: SourceInstance<Extra>
    many?: Many
    required?: boolean
    key?: (data: Base, id: string) => string
    foreignKey?: (data: Extra, id: string) => string
    unmatched?: "ignore" | "error"
  },
): SourceInstance<Enriched<Base, Extra, Field, Many>> {
  return defineSource({
    sourceId: base.sourceId && base.sourceId + "-" + join.as,
    load: async (ctx: SourceContext) => {
      if (!ctx.readSource)
        throw new DocsError(
          "DOCS_SOURCE_MISSING",
          "Source enrichment requires a captured source session.",
        )
      const readSource = ctx.readSource
      const [primary, extra] = await Promise.all([
        readSource(base).then((result) => result.records ?? []),
        readSource(join.from).then((result) => result.records ?? []),
      ])
      const matches = new Map<string, SourceRecord<Extra>[]>()
      const owned = new Set<string>()
      for (const record of extra) {
        if (record.data === undefined)
          throw new DocsError("DOCS_SOURCE_INVALID", "Enrichment requires a data record.", {
            source: record.source,
          })
        const id = join.foreignKey?.(record.data, record.id) ?? record.id
        const key = canonicalJson([id, record.dimensions ?? {}])
        const candidates = matches.get(key) ?? []
        candidates.push(record)
        matches.set(key, candidates)
      }
      const output = await Promise.all(
        primary.map(async (record) => {
          if (record.data === undefined || Object.hasOwn(record.data, join.as))
            throw new DocsError(
              "DOCS_SOURCE_CONFLICT",
              "Enrichment requires an unoccupied field.",
              { source: record.source, field: join.as },
            )
          const id = join.key?.(record.data, record.id) ?? record.id
          const key = canonicalJson([id, record.dimensions ?? {}])
          const candidates = matches.get(key) ?? []
          if ((candidates.length > 1 && !join.many) || (!candidates.length && join.required))
            throw new DocsError(
              "DOCS_SOURCE_CONFLICT",
              "Unexpected enrichment cardinality for " + key + ": " + candidates.length,
              { source: record.source, field: join.as },
            )
          owned.add(key)
          const origins: Provenance[] = []
          for (const related of candidates) {
            if (related.source)
              origins.push({
                source: related.source,
                revision: (await ctx.stat(related.source))?.revision,
                symbol: join.as,
              })
            origins.push(...(related.provenance ?? []))
          }
          const data = {
            ...record.data,
            ...(candidates.length || join.many
              ? { [join.as]: join.many ? candidates.map((item) => item.data) : candidates[0]!.data }
              : {}),
          }
          return {
            ...record,
            replace: undefined,
            data: data as Enriched<Base, Extra, Field, Many>,
            provenance: [...(record.provenance ?? []), ...origins],
            entities: [
              ...(record.entities ?? []),
              ...candidates.flatMap((item) => item.entities ?? []),
            ],
          }
        }),
      )
      if (join.unmatched === "error")
        for (const key of matches.keys())
          if (!owned.has(key))
            throw new DocsError(
              "DOCS_SOURCE_CONFLICT",
              "Unmatched enrichment record " + key + ".",
              { field: join.as },
            )
      return { records: output }
    },
  })
}
