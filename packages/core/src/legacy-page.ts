import type { SourceCollection } from "./authoring.js"
import { DocsError } from "./model.js"

export interface LegacyPage {
  id: string
  title: string
  /** Original executable MDX, read solely for attribution and revision tracking. */
  source: string
  /** A page served by the host that already renders the legacy MDX. */
  url: string
  /** A separately authored Markdown projection offered to Reader, search and agents. */
  projection?: string
  dimensions?: Record<string, string>
  /** Allow scripts inside the opaque-origin frame after the reader explicitly opens it. */
  scripts?: boolean
}

function frameUrl(value: string, source: string) {
  const url = URL.parse(value, "https://docs.invalid")
  const local = value.startsWith("/") && !value.startsWith("//") && url?.origin === "https://docs.invalid"
  if (!url || (!local && (!/^https:\/\//i.test(value) || url.protocol !== "https:")) || url.username || url.password || /[\\<>\s]/.test(value))
    throw new DocsError("DOCS_LEGACY_URL", "Supply a site-relative path or an absolute HTTPS URL.", { source })
  return local ? url.pathname + url.search + url.hash : url.href
}

type LegacyData = { title: string; url: string; scripts: boolean; markdown: string; source: string; subject: string; hasProjection: boolean }

/** Keep legacy execution in its original renderer. Docs SDK consumes a declared, independently reviewable projection. */
export function legacyPages(options: { id: string; pages: readonly LegacyPage[] }): SourceCollection<LegacyData> {
  return { id: options.id, template: { id: "legacy-page", source: "@docs-sdk-dev/core/authoring", revision: "1",
    sections: [{ id: "body", build: ({ data }) => ({
      markdown: data.markdown, source: data.source, derivedFrom: [data.subject],
      widget: { name: "legacy-page", props: { title: data.title, url: data.url, scripts: data.scripts }, description: "Legacy page rendered by its original host" },
      losses: data.hasProjection ? [] : [{ target: "markdown", kind: "mdx-component", severity: "warning", source: data.source,
        message: "The executable legacy page has no authored Markdown projection." }],
    }) }] },
    async from({ scope, read }) {
      return Promise.all(options.pages.map(async page => {
        const source = await read(page.source)
        const url = frameUrl(page.url, page.source)
        if (page.projection && !page.projection.endsWith(".md")) throw new DocsError("DOCS_LEGACY_PROJECTION", "Supply a Markdown projection file.", { source: page.projection })
        const projection = page.projection ? await read(page.projection) : undefined
        const subject = "legacy:" + scope + "/" + page.id
        return { id: page.id, title: page.title, dimensions: page.dimensions, source: page.source,
          data: { title: page.title, url, scripts: page.scripts === true, subject, source: page.projection ?? page.source,
            hasProjection: !!projection?.text.trim(), markdown: (projection?.text.trim() ? projection.text.trim() + "\n\n" : "") + "[Open the legacy page](<" + url + ">)" },
          entities: [{ id: subject, type: "legacy", context: page.dimensions, data: { url, scripts: page.scripts === true },
            provenance: [{ source: page.source, revision: source.revision }, ...(projection ? [{ source: page.projection!, revision: projection.revision }] : [])] }] }
      }))
    } }
}
