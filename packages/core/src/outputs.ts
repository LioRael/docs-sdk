import { contextKey, semanticOutline, type OutlineContribution } from "@docs-sdk-dev/reader"
import {
  artifactEvidence,
  copyPlainParagraph,
  headingPositions,
  headingRanges,
  projectedHeadings,
} from "./markdown-parser.js"
import { DocsError, type Document, type Section } from "./model.js"
import type { Manifest } from "@docs-sdk-dev/reader"
import {
  documentMarkdownTitle,
  sectionMarkdown,
  sectionTitleMarkdown,
} from "./markdown-projection.js"
import { editionLabel, scopeLabel } from "./navigation.js"

export { documentMarkdown, documentMarkdownTitle, sectionMarkdown } from "./markdown-projection.js"
/** Clone an assembly for an independent caller while retaining evidence from parsing its exact Markdown. */
export function cloneCompiledDocument(document: Document): Document {
  const copy = structuredClone(document)
  function transfer(from: Document, to: Document) {
    for (const [i, section] of from.sections.entries()) {
      for (const [j, artifact] of section.artifacts.entries()) {
        const target = to.sections[i]!.artifacts[j]!
        copyPlainParagraph(artifact, target)
        const evidence = artifact.headings && projectedHeadings.get(artifact.headings)
        if (evidence) projectedHeadings.set(target.headings!, evidence)
      }
    }
    from.contextVariants?.forEach(({ document }, index) =>
      transfer(document, to.contextVariants![index]!.document),
    )
  }
  transfer(document, copy)
  return copy
}
function publishedHeadings(section: Section, markdown: string, locate: typeof headingPositions) {
  const headings = section.artifacts.flatMap((artifact) => artifact.headings ?? [])
  if (!headings.length) return {}
  const indexes: number[] = []
  let count = 0
  for (const artifact of section.artifacts) {
    const locations = artifact.headingIndexes
    for (const index of locations?.indexes ?? artifact.headings?.keys() ?? [])
      indexes.push(count + index)
    count += locations?.count ?? artifact.headings?.length ?? 0
  }
  const headingIndexes = section.artifacts.some((artifact) => artifact.headingIndexes)
    ? { count, indexes }
    : undefined
  // Parsing the artifact once here also leaves its search text for the search index.
  const projection =
    section.artifacts.length === 1 ? artifactEvidence(section.artifacts[0]!) : undefined
  const title = section.title && sectionTitleMarkdown(section.title)
  // An ATX title line and the blank line after it close their blocks, so the artifact below
  // them parses exactly as it did alone. A bare carriage return would split the title line.
  const positions = !projection
    ? undefined
    : !title
      ? projection.text === markdown
        ? projection.positions
        : undefined
      : !title.includes("\r") && markdown === title + "\n\n" + projection.text
        ? [
            { line: 0, depth: 2 },
            ...projection.positions.map(({ line, depth }) => ({ line: line + 2, depth })),
          ]
        : undefined
  return {
    headings,
    ...(headingIndexes && { headingIndexes }),
    headingRanges: headingRanges(
      markdown,
      { title: section.title, headings, headingIndexes },
      positions ? () => positions : locate,
    ),
  }
}
function publishedOutline(
  section: Section,
  source: string,
  projected: string,
  projectMarkdown: (text: string) => string,
) {
  if (!section.artifacts.some((artifact) => artifact.outline?.length)) return undefined
  const outline: OutlineContribution[] = []
  const outlineRanges: [string, readonly [number, number]][] = []
  let priorHeadings = 0
  let offset =
    source.length -
    section.artifacts.reduce((length, artifact) => length + artifact.markdown.length + 2, 0) +
    1
  for (const artifact of section.artifacts) {
    for (const item of artifact.outline ?? [])
      outline.push(
        item.position
          ? { ...item, position: { ...item.position, index: priorHeadings + item.position.index } }
          : item,
      )
    for (const [anchor, [from, through]] of artifact.outlineRanges ?? []) {
      const start = offset + from
      const end = offset + through
      if (source === projected) outlineRanges.push([anchor, [start, end]])
      else {
        const before = projectMarkdown(source.slice(0, start))
        const after = projectMarkdown(source.slice(0, end))
        if (!after.startsWith(before) || !projected.startsWith(after))
          throw new DocsError(
            "DOCS_OUTLINE_INVALID",
            "The publication transform changes an outline block boundary.",
            { section: section.id, field: anchor },
          )
        outlineRanges.push([anchor, [before.length, after.length]])
      }
    }
    priorHeadings += artifact.headings?.length ?? 0
    offset += artifact.markdown.length + 2
  }
  return {
    outline,
    ...(outlineRanges.length && { outlineRanges: Object.fromEntries(outlineRanges) }),
  }
}
/** Retain parses for only the last successful manifest. Anchors and section titles are remapped on every build. */
export function createManifestBuilder() {
  let previous = new Map<string, ReturnType<typeof headingPositions>>()
  return (
    documents: Document[],
    buildRevision: string,
    projectMarkdown?: (text: string) => string,
  ) => {
    const current = new Map<string, ReturnType<typeof headingPositions>>()
    const manifest = assembleManifest(documents, buildRevision, projectMarkdown, (text) => {
      const positions = current.get(text) ?? previous.get(text) ?? headingPositions(text)
      current.set(text, positions)
      return positions
    })
    previous = current
    return manifest
  }
}
export function createManifest(
  documents: Document[],
  buildRevision: string,
  projectMarkdown?: (text: string) => string,
): Manifest {
  return assembleManifest(documents, buildRevision, projectMarkdown, headingPositions)
}
function assembleManifest(
  documents: Document[],
  buildRevision: string,
  projectMarkdown = (text: string) => text,
  locate: typeof headingPositions,
): Manifest {
  const dimensionDeclarations = documents.flatMap(
    (document) => document.dimensionDeclarations ?? [],
  )
  return {
    schemaVersion: 1,
    buildRevision,
    ...(dimensionDeclarations.length && { dimensionDeclarations }),
    documents: documents.map((document) => {
      semanticOutline(document)
      const base = `content${document.route}`
      function sectionEntries(document: Document, base: string) {
        const titleMarkdown = projectMarkdown(documentMarkdownTitle(document) + "\n").trimEnd()
        let documentOffset = titleMarkdown.length + 2
        return document.sections.map((section) => {
          const offset = documentOffset
          const source = sectionMarkdown(section)
          const markdown = projectMarkdown(source)
          documentOffset += markdown.trimEnd().length + 2
          return {
            id: section.id,
            title: section.title,
            markdown: `${base}sections/${section.id}.md`,
            documentOffset: offset,
            provenance: section.artifacts.flatMap((artifact) => artifact.provenance),
            ...publishedOutline(section, source, markdown, projectMarkdown),
            ...publishedHeadings(section, markdown, locate),
          }
        })
      }
      return {
        key: document.key,
        identity: document.identity,
        route: document.route,
        ...(document.availability && { availability: document.availability }),
        ...(document.when && { when: document.when }),
        title: document.title,
        ...(document.outlineView !== undefined && { outlineView: document.outlineView }),
        ...(document.navigationHidden && { navigationHidden: true }),
        ...(document.description ? { description: document.description } : {}),
        ...(document.meta && { meta: document.meta }),
        ...(document.showMetadata && { showMetadata: document.showMetadata }),
        ...(document.presentation && { presentation: document.presentation }),
        mode: document.mode,
        ...(document.origin && { origin: document.origin }),
        template: document.template,
        provenance: document.provenance,
        markdown: `${base}index.md`,
        sections: sectionEntries(document, base),
        ...(document.contextDefaults && { contextDefaults: document.contextDefaults }),
        ...(document.contextVariants && {
          contextVariants: document.contextVariants.map(({ context, document }) => {
            const directory = base + "_contexts/" + (contextKey(context) || "absent") + "/"
            return {
              context,
              markdown: directory + "index.md",
              sections: sectionEntries(document, directory),
            }
          }),
        }),
        ...(() => {
          const losses = document.sections.flatMap((section) =>
            section.artifacts.flatMap((artifact) =>
              (artifact.losses ?? []).map((loss) => ({ ...loss, section: section.id })),
            ),
          )
          return losses.length ? { losses } : {}
        })(),
      }
    }),
  }
}

/** A URL the site used to serve, and where it now lives: a page route (optionally with a fragment) or an absolute URL. */
export interface Redirect {
  from: string
  to: string
}

/**
 * Validate redirects against the routes a build publishes and normalize `from` to the trailing-slash form routes use.
 * A redirect may not shadow a page, repeat a `from`, or point at a route the build does not publish: each of those
 * would serve a page that does not exist or hide one that does.
 */
export function resolveRedirects(
  redirects: readonly Redirect[],
  routes: Iterable<string>,
): Redirect[] {
  const published = new Set(routes)
  const seen = new Set<string>()
  const invalid = (index: number, message: string): never => {
    throw new DocsError("DOCS_REDIRECT_INVALID", message, { field: `redirects[${index}]` })
  }
  const resolved = redirects.map((redirect, index) => {
    const { from, to } = redirect ?? {}
    if (
      typeof from !== "string" ||
      !/^\/[^?#\s]*$/.test(from) ||
      from === "/" ||
      from.includes("//") ||
      from.split("/").some((part) => part === "." || part === "..")
    )
      invalid(
        index,
        `Redirect from ${JSON.stringify(from)} must be a site path such as /docs/old/, without a query or fragment.`,
      )
    const path = from.endsWith("/") ? from : `${from}/`
    if (published.has(path))
      invalid(index, `Redirect from ${path} would hide the page published there.`)
    if (seen.has(path)) invalid(index, `Two redirects start from ${path}.`)
    seen.add(path)
    if (typeof to !== "string") invalid(index, `Redirect from ${path} needs a target.`)
    if (/^https?:\/\//.test(to)) {
      try {
        new URL(to)
      } catch {
        invalid(index, `Redirect target ${to} is not a valid URL.`)
      }
    } else if (!published.has(to.split(/[?#]/, 1)[0]!))
      invalid(
        index,
        `Redirect from ${path} points at ${to}, which this build does not publish. Use a page route such as /guide/getting-started/.`,
      )
    return { from: path, to }
  })
  return resolved.sort((left, right) =>
    left.from < right.from ? -1 : left.from > right.from ? 1 : 0,
  )
}

/** A static redirect page: works on any static host, keeps a plain link for clients that ignore refresh, is not indexed. */
export function redirectHtml(to: string) {
  const href = to
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Moved</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${href}">
${to.startsWith("/") && !to.startsWith("//") && !to.includes("#") ? '<script>if (location.hash) location.replace(document.querySelector("link[rel=canonical]").href + location.hash)</script>\n' : ""}<meta http-equiv="refresh" content="0; url=${href}">
</head>
<body><p>This page moved to <a href="${href}">${href}</a>.</p></body>
</html>
`
}

/**
 * The `_redirects` file Netlify and Cloudflare Pages read, so those hosts answer old URLs with a real 301 instead of
 * the static redirect page. Each old URL is listed with and without its trailing slash. Other hosts serve it as an
 * ordinary file and keep using the static pages.
 */
export function hostRedirects(redirects: readonly Redirect[]) {
  return (
    redirects
      .flatMap((redirect) => [
        `${redirect.from} ${redirect.to} 301`,
        `${redirect.from.slice(0, -1)} ${redirect.to} 301`,
      ])
      .join("\n") + "\n"
  )
}

/** URLs a previous build served, as a page or a redirect, that the next one serves as neither. */
export function removedRoutes(
  before: Pick<Manifest, "documents" | "redirects" | "basePath">,
  after: { routes: Iterable<string>; redirects?: readonly Redirect[]; basePath?: string },
) {
  const publicRoutes = (
    routes: Iterable<string>,
    redirects: readonly Redirect[] = [],
    basePath = "",
  ) => [...routes, ...redirects.map((redirect) => redirect.from)].map((route) => basePath + route)
  const served = new Set(publicRoutes(after.routes, after.redirects, after.basePath))
  return [
    ...new Set(
      publicRoutes(
        before.documents.map((document) => document.route),
        before.redirects,
        before.basePath,
      ),
    ),
  ]
    .filter((route) => !served.has(route))
    .sort()
}

export interface BrokenLink {
  url: string
  document: string
  section?: string
  source: string
  line?: number
  reason: "page" | "file" | "fragment"
}

/** Decode a URL part, or undefined when its percent-escapes are malformed (such a link cannot resolve to anything). */
const decode = (text: string, whole: (text: string) => string) => {
  try {
    return whole(text)
  } catch {
    return undefined
  }
}

const artifactAnchors = (artifact: Document["sections"][number]["artifacts"][number]) => [
  ...(artifact.headings ?? []).map((heading) => heading.id),
  ...(artifact.anchors ?? []),
]

/** Every anchor a page has: its sections, headings and authored component anchors. */
export const pageAnchors = (document: Document) => [
  ...document.sections.map((section) => section.id),
  ...document.sections.flatMap((section) => section.artifacts.flatMap(artifactAnchors)),
]

/** Anchors that appear more than once on a page, such as a heading whose slug equals a section ID. Links to them are ambiguous. */
export function duplicateAnchors(documents: readonly Document[]) {
  return documents.flatMap((document) => {
    const seen = new Set(document.sections.map((section) => section.id))
    const duplicates: { document: string; anchor: string; source: string }[] = []
    for (const section of document.sections)
      for (const artifact of section.artifacts)
        for (const anchor of artifactAnchors(artifact)) {
          if (seen.has(anchor))
            duplicates.push({
              document: document.key,
              anchor,
              source: artifact.provenance[0]?.source ?? document.key,
            })
          seen.add(anchor)
        }
    return duplicates
  })
}

/**
 * Site-absolute links that point at nothing the build publishes. A page link (a path ending in `/` or without a file
 * extension) must be a page route or a redirect; a link into the published Markdown (`/content/...`) must name a
 * published file. With `files` (the static files the build publishes), an image must be one of them or a built asset
 * under `/assets/`. Pass the emitted asset paths after bundling to check those links exactly. Other files (downloads, `/robots.txt`) may belong to the host and are not checked. A fragment on a
 * link to a page (or on a same-page `#link`) must name one of its section or heading anchors; fragments through a
 * redirect are not checked, since the redirect may be to another site. Queries are ignored.
 */
export function brokenLinks(
  documents: readonly Document[],
  redirects: readonly Redirect[] = [],
  files?: ReadonlySet<string>,
  generatedAssets?: ReadonlySet<string>,
  {
    checkImages = true,
    check,
  }: {
    checkImages?: boolean
    /** Read only these documents' links; all documents still count as targets. */ check?: (
      document: Document,
    ) => boolean
  } = {},
): BrokenLink[] {
  const anchors = new Map(
    documents.map((document) => [document.route, new Set(pageAnchors(document))]),
  )
  if (documents[0]) anchors.set("/", anchors.get(documents[0].route)!)
  const pages = new Set([...anchors.keys(), ...redirects.map((redirect) => redirect.from)])
  const markdown = new Set(
    documents.flatMap((document) => [
      `/content${document.route}index.md`,
      ...document.sections.map((section) => `/content${document.route}sections/${section.id}.md`),
    ]),
  )
  const broken: BrokenLink[] = []
  for (const document of documents)
    for (const section of check && !check(document) ? [] : document.sections)
      for (const artifact of section.artifacts) {
        const links = [...(artifact.links ?? [])]
        // Generated HTML can contribute an anchor without a Markdown source token.
        const known = new Set(links.map((link) => link.url))
        for (const match of artifact.html.matchAll(/<a\b[^>]* href="(\/(?!\/)[^"]*|#[^"]*)"/g)) {
          const url = match[1]!.replaceAll("&amp;", "&")
          if (!known.has(url)) {
            links.push({ url })
            known.add(url)
          }
        }
        for (const link of links) {
          if (link.image || link.media) {
            if (!files || !checkImages) continue
            const routes =
              document === documents[0] && !link.url.startsWith("/")
                ? [document.route, "/"]
                : [document.route]
            const missing = routes.some((route) => {
              const base = new URL(route, "https://docs.invalid")
              const target = URL.parse(link.url, base)
              if (target && target.origin !== base.origin) return false
              const path =
                target && !/%(?:2f|5c)/i.test(target.pathname)
                  ? decode(target.pathname, decodeURIComponent)
                  : undefined
              return (
                !path ||
                (!files.has(path) && !(generatedAssets?.has(path) ?? path.startsWith("/assets/")))
              )
            })
            if (missing)
              broken.push({
                url: link.url,
                document: document.key,
                section: section.id,
                source: artifact.provenance[0]?.source ?? document.key,
                ...(link.line === undefined ? {} : { line: link.line }),
                reason: "file",
              })
            continue
          }
          const hash = link.url.indexOf("#")
          const fragment = hash === -1 ? "" : decode(link.url.slice(hash + 1), decodeURIComponent)
          const rawPath = link.url.split(/[?#]/, 1)[0]!
          const decoded = decode(rawPath, decodeURI)
          let path = decoded === "" ? document.route : (decoded ?? "")
          const last = path.slice(path.lastIndexOf("/") + 1)
          let reason: BrokenLink["reason"] | undefined
          if (decoded === undefined) reason = "page"
          else if (fragment === undefined) reason = "fragment"
          else if (
            files &&
            rawPath.startsWith("/") &&
            !/%(?:2f|5c)/i.test(rawPath) &&
            files.has(
              decode(
                URL.parse(rawPath, "https://docs.invalid")?.pathname ?? "",
                decodeURIComponent,
              ) ?? "",
            )
          )
            continue
          else if (path.endsWith("/") || !last.includes(".")) {
            if (!path.endsWith("/")) path += "/"
            if (!pages.has(path)) reason = "page"
            else if (fragment && anchors.get(path) && !anchors.get(path)!.has(fragment))
              reason = "fragment"
          } else if (path.startsWith("/content/") && !markdown.has(path)) reason = "file"
          if (reason)
            broken.push({
              url: link.url,
              document: document.key,
              section: section.id,
              source: artifact.provenance[0]?.source ?? document.key,
              ...(link.line === undefined ? {} : { line: link.line }),
              reason,
            })
        }
      }
  return broken
}

/**
 * The site's `llms.txt` (llmstxt.org): one section per scope in manifest order, each page linked to its Markdown, with
 * its edition when it has one and its description when it has one, so an agent can choose what to read. `titles`
 * names scopes as the site's navigation does.
 */
export function llmsText(
  manifest: Pick<Manifest, "documents">,
  title: string,
  titles?: Readonly<Record<string, string>>,
  full?: string,
) {
  const text = (value: string) => value.replace(/[[\]\n]/g, " ")
  const scopes = new Map<string, string[]>()
  for (const document of manifest.documents) {
    const edition = editionLabel(document.identity.dimensions)
    const line =
      `- [${text(document.title)}](/${document.markdown})${edition ? ` (${edition})` : ""}` +
      (document.description ? `: ${text(document.description)}` : "")
    const lines = scopes.get(document.identity.scope)
    if (lines) lines.push(line)
    else scopes.set(document.identity.scope, [line])
  }
  return [
    `# ${title}`,
    "",
    ...(full ? [`> Every page in one file: [llms-full.txt](${full})`, ""] : []),
    ...[...scopes].flatMap(([scope, lines]) => [
      `## ${titles?.[scope] ?? scopeLabel(scope)}`,
      "",
      ...lines,
      "",
    ]),
  ].join("\n")
}

/**
 * The site's `llms-full.txt`: every page's published Markdown in one file, in manifest order, for an agent that reads a
 * whole site at once. Each page follows a `---` line and its URL, with its edition when it has one, so a reader can cite
 * the page and tell editions apart. `pages` holds each page's Markdown as published, links already mounted.
 */
export function llmsFullText(
  pages: readonly {
    route: string
    dimensions: Readonly<Record<string, string>>
    markdown: string
  }[],
  title: string,
) {
  return [
    `# ${title}`,
    "",
    `> Every page of ${title} in Markdown, in navigation order. Each page follows a --- line and its URL.`,
    "",
    ...pages.flatMap((page) => {
      const edition = editionLabel({ ...page.dimensions })
      return [
        "---",
        "",
        `URL: ${page.route}${edition ? ` (${edition})` : ""}`,
        "",
        page.markdown.trimEnd(),
        "",
      ]
    }),
  ].join("\n")
}
