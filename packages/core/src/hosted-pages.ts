import { defineSource } from "./source.js"
import { markdownParser } from "./markdown-parser.js"
import remarkStringify from "remark-stringify"
import { DocsError } from "./model.js"
import type { AccessRule } from "./access.js"

export interface HostedPage {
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
      "DOCS_HOSTED_PAGE_URL",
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

/** Read hosted source files for evidence and publish their independent portable representation. */
export function hostedPages(options: { id: string; pages: readonly HostedPage[] }) {
  return defineSource<never>({
    sourceId: options.id,
    async load({ scope, read }) {
      return {
        records: await Promise.all(
          options.pages.map(async (page) => {
            const source = await read(page.source)
            const url = frameUrl(page.url, page.source)
            if (page.projection && !page.projection.endsWith(".md"))
              throw new DocsError(
                "DOCS_HOSTED_PAGE_PROJECTION",
                "Supply a Markdown projection file.",
                {
                  source: page.projection,
                },
              )
            const projection = page.projection ? await read(page.projection) : undefined
            const text = projection?.text.trim()
            const markdown =
              text && page.projectionFormat === "document" ? hostedDocument(text, url) : text
            const subject = "hosted-page:" + scope + "/" + page.id
            const provenance = [
              {
                source: page.source,
                revision: source.revision,
                ...(source.git && { git: source.git }),
              },
              ...(projection
                ? [
                    {
                      source: page.projection!,
                      revision: projection.revision,
                      ...(projection.git && { git: projection.git }),
                    },
                  ]
                : []),
            ]
            const body = {
              markdown:
                (markdown ? markdown + "\n\n" : "") + "[Open the original page](<" + url + ">)",
              source: page.projection ?? page.source,
              derivedFrom: [subject],
              widget: {
                name: "external-page",
                props: { title: page.title, url, scripts: page.scripts === true },
                description: "Interactive page rendered by its original host",
              },
              ...(!text && {
                losses: [
                  {
                    target: "markdown" as const,
                    kind: "mdx-component" as const,
                    severity: "warning" as const,
                    source: page.source,
                    message: "The hosted page has no authored Markdown projection.",
                  },
                ],
              }),
            }
            return {
              id: page.id,
              title: page.title,
              dimensions: page.dimensions,
              source: page.source,
              ...(page.access !== undefined && { access: page.access }),
              ...(page.editionAccess !== undefined && { editionAccess: page.editionAccess }),
              replace: body,
              document: {
                scope,
                id: page.id,
                title: page.title,
                dimensions: page.dimensions,
                file: page.source,
                parts: [body],
                provenance,
                entities: [
                  {
                    id: subject,
                    type: "hosted-page",
                    context: page.dimensions,
                    data: { url, scripts: page.scripts === true },
                    provenance,
                  },
                ],
              },
            }
          }),
        ),
      }
    },
  })
}
