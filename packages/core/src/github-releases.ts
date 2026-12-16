import type { SourceContext } from "./source.js"
import { defineSource } from "./source.js"
import type { SourceInstance } from "./source.js"
import { DocsError } from "./model.js"

/** The fields of a captured GitHub release that the loader has validated. */
type GitHubRelease = {
  id: number
  tag_name: string
  name?: string | null
  html_url: string
  published_at: string
  prerelease: boolean
  body?: string | null
}

interface Release {
  remoteId: number
  tag: string
  name: string
  publishedAt: string
  url: string
  prerelease: boolean
}

/** Consume a captured GitHub REST releases array. The source host supplies its bytes and revision. */
export function githubReleases(options: { file: string }): SourceInstance<Release> {
  return defineSource({
    sourceId: "github-releases",
    cache: { version: "1", inputs: "context" as const, options },
    load: async ({ read, scope }: SourceContext) => {
      const { text, revision, git } = await read(options.file)
      function invalid(field: string, message: string): never {
        throw new DocsError("DOCS_SOURCE_INVALID", message, { source: options.file, field })
      }
      let snapshot: unknown
      try {
        snapshot = JSON.parse(text)
      } catch {
        return { records: invalid("$", "Expected a captured JSON array of GitHub releases.") }
      }
      if (!Array.isArray(snapshot))
        return { records: invalid("$", "Expected a captured JSON array of GitHub releases.") }
      const ids = new Set<number>()
      return {
        records: snapshot.flatMap((item, index) => {
          const field = "[" + index + "]"
          if (!item || typeof item !== "object" || Array.isArray(item))
            return invalid(field, "Expected a GitHub release.")
          if (typeof item.draft !== "boolean")
            return invalid(field + ".draft", "Expected a draft flag.")
          if (item.draft) return []
          if (!Number.isSafeInteger(item.id) || item.id < 1 || ids.has(item.id))
            return invalid(field + ".id", "Expected a unique positive numeric release ID.")
          ids.add(item.id)
          for (const key of ["tag_name", "published_at", "html_url"] as const) {
            if (typeof item[key] !== "string" || !item[key].trim())
              return invalid(field + "." + key, "Expected nonempty text.")
          }
          if (!/^https?:\/\//i.test(item.html_url))
            return invalid(field + ".html_url", "Expected a web URL.")
          if (typeof item.prerelease !== "boolean")
            return invalid(field + ".prerelease", "Expected a prerelease flag.")
          for (const key of ["body", "name"] as const) {
            if (item[key] != null && typeof item[key] !== "string")
              return invalid(field + "." + key, "Expected text or null.")
          }
          const release = item as GitHubRelease
          const id = String(release.id)
          const data: Release = {
            remoteId: release.id,
            tag: release.tag_name,
            name: release.name || release.tag_name,
            url: release.html_url,
            publishedAt: release.published_at,
            prerelease: release.prerelease,
          }
          const entity = "release:" + scope + "/" + id
          const provenance = [{ source: options.file, revision, symbol: id, ...(git && { git }) }]
          return [
            {
              id,
              title: data.name,
              source: options.file,
              data,
              provenance,
              entities: [{ id: entity, type: "release", data: { ...data }, provenance }],
              document: {
                id,
                scope,
                title: data.name,
                file: options.file,
                sourceRevision: revision,
                ...(git && { git }),
                parts: [
                  { markdown: release.body ?? "", source: options.file, derivedFrom: [entity] },
                ],
              },
            },
          ]
        }),
      }
    },
  })
}
