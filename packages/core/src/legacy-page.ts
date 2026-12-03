import type { SourceCollection } from "./authoring.js"
import { markdownParser } from "./markdown-parser.js"
import remarkStringify from "remark-stringify"
import { DocsError } from "./model.js"
import type { AccessRule } from "./access.js"

export interface LegacyPage {
  access?: AccessRule
  editionAccess?: AccessRule
  id: string
  title: string
  /** Original executable MDX, read solely for attribution and revision tracking. */
  source: string
  /** A page served by the host that already renders the legacy MDX. */
  url: string
  /** A separately authored Markdown projection offered to Reader, search and agents. */
  projection?: string
  /** A complete Markdown page exported by the original host. Resolve relative links against its URL. */
  projectionFormat?: "fragment" | "document"
  dimensions?: Record<string, string>
  /** Allow scripts inside the opaque-origin frame after the reader explicitly opens it. */
  scripts?: boolean
}

function frameUrl(value: string, source: string) {
  const url = URL.parse(value, "https://docs.invalid")
  const local =
    value.startsWith("/") && !value.startsWith("//") && url?.origin === "https://docs.invalid"
  if (
    !url ||
    (!local && (!/^https:\/\//i.test(value) || url.protocol !== "https:")) ||
    url.username ||
    url.password ||
    /[\\<>\s]/.test(value)
  )
    throw new DocsError(
      "DOCS_LEGACY_URL",
      "Supply a site-relative path or an absolute HTTPS URL.",
      { source },
    )
  return local ? url.pathname + url.search + url.hash : url.href
}

const documentPrinter = markdownParser().use(remarkStringify, { fences: true, bullet: "-" })

function hostedDocument(text: string, url: string) {
  const tree = documentPrinter.parse(text)
  const absolute = new URL(url, "https://docs.invalid")
  function visit(node: (typeof tree.children)[number]) {
    if (node.type === "heading" && node.depth === 1) node.depth = 2
    if ("url" in node && !/^[a-z][a-z0-9+.-]*:/i.test(node.url)) {
      const target = new URL(node.url, absolute)
      node.url =
        url.startsWith("/") && target.origin === absolute.origin
          ? target.pathname + target.search + target.hash
          : target.href
    }
    if ("children" in node) node.children.forEach(visit)
  }
  tree.children.forEach(visit)
  return documentPrinter.stringify(tree).trim()
}

type LegacyData = {
  title: string
  url: string
  scripts: boolean
  markdown: string
  source: string
  subject: string
  hasProjection: boolean
}

/** Keep legacy execution in its original renderer. Docs SDK consumes a declared, independently reviewable projection. */
export function legacyPages(options: {
  id: string
  pages: readonly LegacyPage[]
}): SourceCollection<LegacyData> {
  return {
    id: options.id,
    template: {
      id: "legacy-page",
      source: "@docs-sdk-dev/core/authoring",
      revision: "2",
      sections: [
        {
          id: "body",
          build: ({ data }) => ({
            markdown: data.markdown,
            source: data.source,
            derivedFrom: [data.subject],
            widget: {
              name: "legacy-page",
              props: { title: data.title, url: data.url, scripts: data.scripts },
              description: "Legacy page rendered by its original host",
            },
            losses: data.hasProjection
              ? []
              : [
                  {
                    target: "markdown",
                    kind: "mdx-component",
                    severity: "warning",
                    source: data.source,
                    message: "The executable legacy page has no authored Markdown projection.",
                  },
                ],
          }),
        },
      ],
    },
    async from({ scope, read }) {
      return Promise.all(
        options.pages.map(async (page) => {
          const source = await read(page.source)
          const url = frameUrl(page.url, page.source)
          if (page.projection && !page.projection.endsWith(".md"))
            throw new DocsError("DOCS_LEGACY_PROJECTION", "Supply a Markdown projection file.", {
              source: page.projection,
            })
          const projection = page.projection ? await read(page.projection) : undefined
          const text = projection?.text.trim()
          const markdown =
            text && page.projectionFormat === "document" ? hostedDocument(text, url) : text
          const subject = "legacy:" + scope + "/" + page.id
          return {
            id: page.id,
            title: page.title,
            dimensions: page.dimensions,
            source: page.source,
            ...(page.access !== undefined && { access: page.access }),
            ...(page.editionAccess !== undefined && { editionAccess: page.editionAccess }),
            data: {
              title: page.title,
              url,
              scripts: page.scripts === true,
              subject,
              source: page.projection ?? page.source,
              hasProjection: !!text,
              markdown:
                (markdown ? markdown + "\n\n" : "") + "[Open the legacy page](<" + url + ">)",
            },
            entities: [
              {
                id: subject,
                type: "legacy",
                context: page.dimensions,
                data: { url, scripts: page.scripts === true },
                provenance: [
                  { source: page.source, revision: source.revision },
                  ...(projection
                    ? [{ source: page.projection!, revision: projection.revision }]
                    : []),
                ],
              },
            ],
          }
        }),
      )
    },
  }
}
