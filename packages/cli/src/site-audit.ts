import type { MetadataDiagnostic, ResolvedMetadata } from "@docs-sdk-dev/core/metadata"
import { parse, type DefaultTreeAdapterTypes } from "parse5"
import { createReader, sharedPageContext, type Context, type Manifest } from "@docs-sdk-dev/reader"

function elementsOf(text: string) {
  const elements: DefaultTreeAdapterTypes.Element[] = []
  function visit(node: DefaultTreeAdapterTypes.Node) {
    if ("tagName" in node) elements.push(node)
    if ("childNodes" in node) node.childNodes.forEach(visit)
  }
  visit(parse(text, { sourceCodeLocationInfo: true }))
  return elements
}
const attr = (element: DefaultTreeAdapterTypes.Element | undefined, name: string) =>
  element?.attrs.find((a) => a.name === name)?.value
const textOf = (element: DefaultTreeAdapterTypes.Element) =>
  element.childNodes
    .flatMap((node) => ("value" in node ? [node.value] : []))
    .join("")
    .trim()

function decode(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const routeOf = (path: string) => path.replace(/\/index\.html$/, "/").replace(/\/?$/, "/")

function pageProblem(
  page: Manifest["documents"][number],
  artifact: string,
  code: string,
  message: string,
  line?: number,
) {
  return {
    domain: "site",
    severity: code === "DOCS_SITE_LINK" ? "error" : "warning",
    code,
    message,
    location: {
      document: page.key,
      source: page.provenance[0]?.source,
      dimensions: page.identity.dimensions,
    },
    related: page.provenance,
    detail: { artifact, line },
  }
}

export async function auditSite(
  manifest: Manifest,
  read: (path: string) => Promise<string>,
  has?: (path: string) => boolean,
  readBytes?: (path: string) => Promise<Uint8Array>,
) {
  const findings = []
  const canonicalPages = new Map<string, string>()
  const languageLinks = new Map<string, Set<string>>()
  const forbidden = new Set<string>()
  const prepared = has?.("metadata.json")
    ? (JSON.parse(await read("metadata.json")) as Record<
        string,
        {
          metadata: ResolvedMetadata
          diagnostics?: readonly MetadataDiagnostic[]
          sources?: Record<string, string>
          image?: { path: string; mode: string }
        }
      >)
    : undefined
  const web = manifest.projections?.targets.some((target) => target.target === "web")
  if (web === false) return { status: "not-applicable", checked: 0, findings: [] }
  const contextual = manifest.documents.some(
    (page) => page.availability || page.contextVariants?.length,
  )
  const contextPages =
    contextual && has?.("dimensions.json")
      ? (
          JSON.parse(await read("dimensions.json")) as {
            contextPages?: Record<string, { context: Context; file: string }[]>
          }
        ).contextPages
      : undefined
  const reader = contextPages && createReader(manifest, read)
  const mount = manifest.basePath ?? ""
  const pages = new Map(manifest.documents.map((page) => [page.route, page]))
  const redirects = new Map(manifest.redirects?.map(({ from, to }) => [from, to]))
  // Keep only the anchor index and unresolved fragments. Parsed HTML trees are large.
  const targets = new Map<string, Set<string>>()
  const fragments: { key: string; id: string; finding: ReturnType<typeof pageProblem> }[] = []
  for (const page of manifest.documents) {
    const file = page.route.slice(1) + "index.html"
    const elements = elementsOf(await read(file))
    const metadata = prepared?.[page.key]
    const meta = (name: string) =>
      elements.find(
        (el) =>
          el.tagName === "meta" && (attr(el, "name") === name || attr(el, "property") === name),
      )
    const problem = (code: string, message: string, element?: DefaultTreeAdapterTypes.Element) =>
      pageProblem(page, file, code, message, element?.sourceCodeLocation?.startLine)
    for (const diagnostic of metadata?.diagnostics ?? [])
      findings.push(problem(diagnostic.code, diagnostic.message))
    for (const field of [
      "description",
      "robots",
      "og:title",
      "og:image",
      "twitter:card",
      "twitter:title",
      "twitter:image",
    ]) {
      if (
        elements.filter(
          (el) => el.tagName === "meta" && [attr(el, "name"), attr(el, "property")].includes(field),
        ).length > 1
      )
        findings.push(
          problem("DOCS_SITE_METADATA_DUPLICATE", "Publish a single " + field + " tag."),
        )
    }
    if (elements.filter((el) => el.tagName === "title").length > 1)
      findings.push(problem("DOCS_SITE_METADATA_DUPLICATE", "Publish one title element."))
    const canonical = elements.find(
      (el) => el.tagName === "link" && attr(el, "rel")?.split(/\s+/).includes("canonical"),
    )
    const href = attr(canonical, "href")
    const url = href && URL.parse(href)
    const origin = url && /^https?:$/.test(url.protocol) ? url.origin : "https://site.invalid"
    const address = new URL(mount + page.route, origin)
    function checkRendered(
      pageElements: readonly DefaultTreeAdapterTypes.Element[],
      artifact: string,
      context?: Context,
    ) {
      const projection = reader ? reader.projection(page.identity, context ?? {}) : page
      const key = projection?.markdown ?? page.markdown
      const anchors = new Set<string>()
      const base = attr(
        pageElements.find((el) => el.tagName === "base"),
        "href",
      )
      const relativeTo = base ? (URL.parse(base, address) ?? address) : address
      const seen = new Set<string>()
      for (const el of pageElements) {
        const id = attr(el, "id")
        if (id) anchors.add(id)
        if (el.tagName !== "a") continue
        const name = attr(el, "name")
        if (name) anchors.add(name)
        const link = attr(el, "href")
        if (
          !link ||
          seen.has(link) ||
          attr(el, "rel")?.toLowerCase().split(/\s+/).includes("external")
        )
          continue
        seen.add(link)
        const target = URL.parse(link, relativeTo)
        if (!target || target.origin !== origin) continue
        if (mount && target.pathname !== mount && !target.pathname.startsWith(mount + "/")) continue
        const path = decode(target.pathname.slice(mount.length))
        const route = routeOf(path)
        const redirected = redirects.get(route)
        const destination = pages.get(redirected ?? route)
        const line = el.sourceCodeLocation?.startLine
        const broken = () =>
          pageProblem(
            page,
            artifact,
            "DOCS_SITE_LINK",
            "Repair the internal link to " + link + ".",
            line,
          )
        if (!destination) {
          if (!redirected && has && !has(path.slice(1)) && !has(route.slice(1) + "index.html"))
            findings.push(broken())
          continue
        }
        const fragment = decode(target.hash.slice(1).split(":~:")[0]!)
        if (!fragment || fragment.toLowerCase() === "top") continue
        const params = target.searchParams
        const selection = sharedPageContext(
          destination.identity.dimensions,
          params.get("pm"),
          params,
        )
        const targetKey =
          destination === page && link.startsWith("#")
            ? key
            : (reader?.projection(destination.identity, selection)?.markdown ??
              destination.markdown)
        fragments.push({ key: targetKey, id: fragment, finding: broken() })
      }
      targets.set(key, anchors)
      for (const section of projection?.sections ?? [])
        for (const heading of section.headings ?? []) {
          if (anchors.has(heading.id)) continue
          const finding = problem(
            "DOCS_SITE_ANCHOR",
            "Restore the published heading anchor #" + heading.id + " in the page renderer.",
          )
          finding.detail.artifact = artifact
          findings.push(finding)
        }
    }
    checkRendered(elements, file)
    for (const alternate of contextPages?.[page.route] ?? [])
      checkRendered(elementsOf(await read(alternate.file)), alternate.file, alternate.context)
    const title = elements.find((el) => el.tagName === "title")
    if (!title?.childNodes.some((n) => "value" in n && n.value.trim()))
      findings.push(problem("DOCS_SITE_TITLE", "Supply a readable HTML title.", title))
    if (!attr(meta("description"), "content")?.trim())
      findings.push(
        problem("DOCS_SITE_DESCRIPTION", "Add a page description for search and link previews."),
      )
    if (!attr(meta("viewport"), "content")?.includes("width=device-width"))
      findings.push(
        problem("DOCS_SITE_VIEWPORT", "Set a device-width viewport for mobile readers."),
      )
    if (!elements.some((el) => el.tagName === "h1"))
      findings.push(problem("DOCS_SITE_HEADING", "Provide a primary heading in the rendered page."))
    if (
      (!url || !["https:", "http:"].includes(url.protocol)) &&
      !(metadata?.sources?.canonical && !metadata.metadata.canonical)
    )
      findings.push(
        problem(
          "DOCS_SITE_CANONICAL",
          "Set the Site URL or supply an absolute canonical URL.",
          canonical,
        ),
      )
    else if (url) {
      const mounted = (manifest.basePath ?? "") + page.route
      const isSelf = url.pathname === mounted
      const noindex = /(?:^|[,\s])noindex(?:$|[,\s])/i.test(attr(meta("robots"), "content") ?? "")
      if (metadata && metadata.metadata.robots.index === noindex)
        findings.push(
          problem(
            "DOCS_SITE_INDEXING",
            "Match the HTML robots directive to the published indexing policy.",
          ),
        )
      const previous = (!metadata || isSelf) && canonicalPages.get(url.href)
      if (previous)
        findings.push(
          problem(
            "DOCS_SITE_CANONICAL_DUPLICATE",
            "The canonical URL is also used by " + previous,
            canonical,
          ),
        )
      if ((!metadata || isSelf) && !noindex) canonicalPages.set(url.href, page.route)
      if (isSelf && noindex) forbidden.add(url.href)
      const alternates = new Set(
        elements
          .filter(
            (el) =>
              el.tagName === "link" && attr(el, "hreflang") && attr(el, "hreflang") !== "x-default",
          )
          .flatMap((el) => attr(el, "href") ?? []),
      )
      if (alternates.size) languageLinks.set(url.href, alternates)
      if (
        (!metadata || metadata.metadata.openGraph) &&
        attr(meta("og:url"), "content") !== url.href
      )
        findings.push(
          problem(
            "DOCS_SITE_OG_URL",
            "Match the link preview URL to the canonical URL.",
            meta("og:url"),
          ),
        )
    }
    const social = attr(meta("og:image"), "content")
    if (social) {
      if (!attr(meta("og:image:alt"), "content")?.trim())
        findings.push(problem("DOCS_SITE_SOCIAL_ALT", "Supply alt text for the Open Graph image."))
      if (metadata?.image?.mode === "static" && has) {
        if (!has(metadata.image.path)) {
          findings.push(
            problem(
              "DOCS_SITE_SOCIAL_IMAGE",
              "Publish the generated Open Graph image in this revision.",
            ),
          )
        } else if (readBytes) {
          const bytes = Buffer.from(await readBytes(metadata.image.path))
          const png =
            bytes.length >= 24 &&
            bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          const dimensions =
            png &&
            bytes.readUInt32BE(16) === Number(attr(meta("og:image:width"), "content")) &&
            bytes.readUInt32BE(20) === Number(attr(meta("og:image:height"), "content"))
          if (!dimensions || attr(meta("og:image:type"), "content") !== "image/png") {
            findings.push(
              problem(
                "DOCS_SITE_SOCIAL_FORMAT",
                "Match the declared PNG type and dimensions to the published image.",
              ),
            )
          }
        }
      }
      const local = URL.parse(social)
      if (!local && !social.startsWith("/"))
        findings.push(
          problem("DOCS_SITE_SOCIAL_IMAGE", "Give the Open Graph image a public HTTP URL."),
        )
    }
    for (const image of elements.filter(
      (el) => el.tagName === "img" && attr(el, "alt") === undefined,
    ))
      findings.push(
        problem(
          "DOCS_SITE_IMAGE_ALT",
          "Add alternative text, or an empty alt attribute for a decorative image.",
          image,
        ),
      )
  }
  for (const { key, id, finding } of fragments)
    if (!targets.get(key)?.has(id)) findings.push(finding)
  const siteFinding = (code: string, message: string, artifact: string) => ({
    domain: "site",
    severity: "warning",
    code,
    message,
    location: { source: "docs.config.ts" },
    related: [],
    detail: { artifact },
  })
  for (const [url, links] of languageLinks) {
    for (const alternate of links)
      if (!languageLinks.get(alternate)?.has(url))
        findings.push(
          siteFinding(
            "DOCS_SITE_HREFLANG",
            "Link language editions back to " + url + ".",
            "metadata.json",
          ),
        )
  }
  if (canonicalPages.size || forbidden.size) {
    if (has && !has("sitemap.xml"))
      findings.push(
        siteFinding(
          "DOCS_SITE_SITEMAP",
          "Publish a sitemap for the canonical document URLs.",
          "sitemap.xml",
        ),
      )
    else if (has) {
      const sitemap = elementsOf(await read("sitemap.xml"))
      const locations = (elements: ReturnType<typeof elementsOf>) =>
        elements.filter((el) => el.tagName === "loc").map(textOf)
      const listed = new Set(
        sitemap.some((el) => el.tagName === "sitemapindex")
          ? (
              await Promise.all(
                locations(sitemap).map(async (href) => {
                  const path = URL.parse(href)?.pathname.slice((manifest.basePath ?? "").length + 1)
                  return path && has(path) ? locations(elementsOf(await read(path))) : []
                }),
              )
            ).flat()
          : locations(sitemap),
      )
      for (const url of forbidden)
        if (listed.has(url))
          findings.push(
            siteFinding(
              "DOCS_SITE_INDEXING",
              "Remove noindex URL from the sitemap: " + url,
              "sitemap.xml",
            ),
          )
      if (prepared && has("robots.txt")) {
        const sitemapLines = (await read("robots.txt"))
          .split(/\r?\n/)
          .filter((line) => /^sitemap:/i.test(line))
        if (sitemapLines.some((line) => !URL.parse(line.slice(line.indexOf(":") + 1).trim())))
          findings.push(
            siteFinding(
              "DOCS_SITE_ROBOTS",
              "Use an absolute Sitemap URL in robots.txt.",
              "robots.txt",
            ),
          )
      }
      if (prepared)
        for (const url of listed)
          if (!canonicalPages.has(url) && !forbidden.has(url))
            findings.push(
              siteFinding(
                "DOCS_SITE_SITEMAP_UNEXPECTED_URL",
                "Remove URLs outside the public canonical index: " + url,
                "sitemap.xml",
              ),
            )
      for (const url of canonicalPages.keys())
        if (!listed.has(url))
          findings.push(
            siteFinding(
              "DOCS_SITE_SITEMAP_URL",
              "Include the page's canonical URL in the sitemap: " + url,
              "sitemap.xml",
            ),
          )
    }
  }
  for (const redirect of manifest.redirects ?? []) {
    const file = redirect.from.slice(1) + "index.html"
    const expected = redirect.to.startsWith("/")
      ? (manifest.basePath ?? "") + redirect.to
      : redirect.to
    const elements = has && !has(file) ? [] : elementsOf(await read(file))
    const refresh = elements.find(
      (el) => el.tagName === "meta" && attr(el, "http-equiv")?.toLowerCase() === "refresh",
    )
    const refreshTarget = attr(refresh, "content")?.match(/^0\s*;\s*url=(.*)$/i)?.[1]
    if (
      refreshTarget !== expected ||
      !elements.some((el) => el.tagName === "a" && attr(el, "href") === expected)
    )
      findings.push(
        siteFinding(
          "DOCS_SITE_REDIRECT",
          "Point the static redirect and its readable link to " + expected,
          file,
        ),
      )
  }
  for (const delivery of manifest.projections?.deliveries ?? []) {
    if (delivery.id !== "changelog-rss") continue
    for (const file of delivery.files.filter((path) => path.endsWith(".xml"))) {
      const elements = elementsOf(await read(file))
      if (
        !elements.some((el) => el.tagName === "rss") ||
        !elements.some((el) => el.tagName === "channel") ||
        !elements.some((el) => el.tagName === "title" && textOf(el))
      )
        findings.push(
          siteFinding("DOCS_SITE_FEED", "Publish a readable RSS channel with a title.", file),
        )
    }
  }
  return {
    status: findings.length ? "findings" : "pass",
    checked: manifest.documents.length,
    findings,
  }
}
