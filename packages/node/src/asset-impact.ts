import type { Document } from "@docs-sdk-dev/core"
import type { FileChange, SourceIndex } from "@docs-sdk-dev/core/reader"

type AssetReaders = NonNullable<SourceIndex["publicAssets"]>
const origin = "https://docs.invalid"

/** Index recorded links to published files. The first document is also rendered at the Site root. */
export function assetReaders(
  documents: readonly Document[],
  files: ReadonlySet<string>,
  prefix: "public" | "",
): AssetReaders {
  const readers: AssetReaders = Object.create(null)
  if (!files.size) return readers
  for (const document of documents) {
    const sections = new Map<string, Set<string>>()
    for (const section of document.sections)
      for (const artifact of section.artifacts)
        for (const link of artifact.links ?? []) {
          const bases =
            document === documents[0] && link.image && !link.url.startsWith("/")
              ? [document.route, "/"]
              : [document.route]
          for (const base of bases) {
            const url = URL.parse(link.url, origin + base)
            if (url?.origin !== origin || /%(?:2f|5c)/i.test(url.pathname)) continue
            let path: string
            try {
              path = prefix + decodeURIComponent(url.pathname)
            } catch {
              continue
            }
            if (!files.has(path)) continue
            const ids = sections.get(path) ?? new Set<string>()
            ids.add(section.id)
            sections.set(path, ids)
          }
        }
    for (const [path, ids] of sections)
      (readers[path] ??= []).push({ route: document.route, sections: [...ids].sort() })
  }
  for (const items of Object.values(readers))
    items.sort((left, right) => (left.route < right.route ? -1 : left.route > right.route ? 1 : 0))
  return readers
}

export function changedAssetReaders(
  changes: readonly FileChange[],
  before?: AssetReaders,
  after?: AssetReaders,
) {
  return changes
    .flatMap((change) => {
      const routes = new Map<string, Set<string>>()
      for (const { route, sections } of [
        ...(before?.[change.path] ?? []),
        ...(after?.[change.path] ?? []),
      ]) {
        const ids = routes.get(route) ?? new Set<string>()
        for (const section of sections) ids.add(section)
        routes.set(route, ids)
      }
      const documents = [...routes.keys()]
        .sort()
        .map((route) => ({ route, sections: [...routes.get(route)!].sort() }))
      return documents.length ? [{ ...change, documents }] : []
    })
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
}
