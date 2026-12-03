import { parse, type DefaultTreeAdapterTypes } from "parse5"
import type { Manifest } from "@docs-sdk-dev/reader"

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

export async function auditSite(
  manifest: Manifest,
  read: (path: string) => Promise<string>,
  has?: (path: string) => boolean,
) {
  const findings = []
  const canonicalPages = new Map<string, string>()
  const web = manifest.projections?.targets.some((target) => target.target === "web")
  if (web === false) return { status: "not-applicable", checked: 0, findings: [] }
  for (const page of manifest.documents) {
    const file = page.route.slice(1) + "index.html"
    const elements = elementsOf(await read(file))
    const meta = (name: string) =>
      elements.find(
        (el) =>
          el.tagName === "meta" && (attr(el, "name") === name || attr(el, "property") === name),
      )
    const problem = (code: string, message: string, element?: DefaultTreeAdapterTypes.Element) => ({
      domain: "site",
      severity: "warning",
      code,
      message,
      location: {
        document: page.key,
        source: page.provenance[0]?.source,
        dimensions: page.identity.dimensions,
      },
      related: page.provenance,
      detail: { artifact: file, line: element?.sourceCodeLocation?.startLine },
    })
    const anchors = new Set(elements.map((el) => attr(el, "id")).filter(Boolean))
    for (const section of page.sections)
      for (const heading of section.headings ?? []) {
        if (!anchors.has(heading.id))
          findings.push(
            problem(
              "DOCS_SITE_ANCHOR",
              "Restore the published heading anchor #" + heading.id + " in the page renderer.",
            ),
          )
      }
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
    const canonical = elements.find(
      (el) => el.tagName === "link" && attr(el, "rel")?.split(/\s+/).includes("canonical"),
    )
    const href = attr(canonical, "href")
    const url = href && URL.parse(href)
    if (!url || !["https:", "http:"].includes(url.protocol))
      findings.push(
        problem(
          "DOCS_SITE_CANONICAL",
          "Set the Site URL or supply an absolute canonical URL.",
          canonical,
        ),
      )
    else {
      const previous = canonicalPages.get(url.href)
      if (previous)
        findings.push(
          problem(
            "DOCS_SITE_CANONICAL_DUPLICATE",
            "The canonical URL is also used by " + previous,
            canonical,
          ),
        )
      canonicalPages.set(url.href, page.route)
      if (attr(meta("og:url"), "content") !== url.href)
        findings.push(
          problem(
            "DOCS_SITE_OG_URL",
            "Match the link preview URL to the canonical URL.",
            meta("og:url"),
          ),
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
  const siteFinding = (code: string, message: string, artifact: string) => ({
    domain: "site",
    severity: "warning",
    code,
    message,
    location: { source: "docs.config.ts" },
    related: [],
    detail: { artifact },
  })
  if (canonicalPages.size) {
    if (has && !has("sitemap.xml"))
      findings.push(
        siteFinding(
          "DOCS_SITE_SITEMAP",
          "Publish a sitemap for the canonical document URLs.",
          "sitemap.xml",
        ),
      )
    else if (has) {
      const listed = new Set(
        elementsOf(await read("sitemap.xml"))
          .filter((el) => el.tagName === "loc")
          .map(textOf),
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
