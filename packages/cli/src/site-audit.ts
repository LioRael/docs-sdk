import { parse, type DefaultTreeAdapterTypes } from "parse5"
import type { Manifest } from "@docs-sdk-dev/reader"

export async function auditSite(manifest: Manifest, read: (path: string) => Promise<string>) {
  const findings = []
  const canonicalPages = new Map<string, string>()
  const web = manifest.projections?.targets.some(target => target.target === "web")
  if (web === false) return { status: "not-applicable", checked: 0, findings: [] }
  for (const page of manifest.documents) {
    const file = page.route.slice(1) + "index.html"
    const html = parse(await read(file), { sourceCodeLocationInfo: true })
    const elements: DefaultTreeAdapterTypes.Element[] = []
    function visit(node: DefaultTreeAdapterTypes.Node) {
      if ("tagName" in node) elements.push(node)
      if ("childNodes" in node) node.childNodes.forEach(visit)
    }
    visit(html)
    const attr = (element: DefaultTreeAdapterTypes.Element | undefined, name: string) => element?.attrs.find(a => a.name === name)?.value
    const meta = (name: string) => elements.find(el => el.tagName === "meta" && (attr(el, "name") === name || attr(el, "property") === name))
    const problem = (code: string, message: string, element?: DefaultTreeAdapterTypes.Element) => ({
      domain: "site", severity: "warning", code, message, location: { document: page.key, source: page.provenance[0]?.source, dimensions: page.identity.dimensions },
      related: page.provenance, detail: { artifact: file, line: element?.sourceCodeLocation?.startLine },
    })
    const title = elements.find(el => el.tagName === "title")
    if (!title?.childNodes.some(n => "value" in n && n.value.trim())) findings.push(problem("DOCS_SITE_TITLE", "Supply a readable HTML title.", title))
    if (!attr(meta("description"), "content")?.trim()) findings.push(problem("DOCS_SITE_DESCRIPTION", "Add a page description for search and link previews."))
    if (!attr(meta("viewport"), "content")?.includes("width=device-width")) findings.push(problem("DOCS_SITE_VIEWPORT", "Set a device-width viewport for mobile readers."))
    if (!elements.some(el => el.tagName === "h1")) findings.push(problem("DOCS_SITE_HEADING", "Provide a primary heading in the rendered page."))
    const canonical = elements.find(el => el.tagName === "link" && attr(el, "rel")?.split(/\s+/).includes("canonical"))
    const href = attr(canonical, "href")
    const url = href && URL.parse(href)
    if (!url || !["https:", "http:"].includes(url.protocol)) findings.push(problem("DOCS_SITE_CANONICAL", "Set the Site URL or supply an absolute canonical URL.", canonical))
    else {
      const previous = canonicalPages.get(url.href)
      if (previous) findings.push(problem("DOCS_SITE_CANONICAL_DUPLICATE", "The canonical URL is also used by " + previous, canonical))
      canonicalPages.set(url.href, page.route)
      if (attr(meta("og:url"), "content") !== url.href) findings.push(problem("DOCS_SITE_OG_URL", "Match the link preview URL to the canonical URL.", meta("og:url")))
    }
    for (const image of elements.filter(el => el.tagName === "img" && attr(el, "alt") === undefined))
      findings.push(problem("DOCS_SITE_IMAGE_ALT", "Add alternative text, or an empty alt attribute for a decorative image.", image))
  }
  return { status: findings.length ? "findings" : "pass", checked: manifest.documents.length, findings }
}
