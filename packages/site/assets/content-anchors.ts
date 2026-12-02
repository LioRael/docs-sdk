import { parseFragment, type DefaultTreeAdapterTypes } from "parse5"
import { DocsError, type Artifact } from "@docs-sdk-dev/core"

export function checkRenderedContent(artifact: Artifact, html: string) {
  const anchors = [...artifact.headings?.map(heading => heading.id) ?? [], ...artifact.anchors ?? []]
  const interactive = !!(artifact.islands?.length || artifact.embeddedExamples?.length)
  if (!anchors.length && !interactive) return
  const counts = new Map(anchors.map(anchor => [anchor, 0]))
  function visit(node: DefaultTreeAdapterTypes.Node, islands: string[], collectAnchors: boolean) {
    if ("attrs" in node) {
      const id = node.attrs.find(attr => attr.name === "id")?.value
      if (collectAnchors && id && counts.has(id)) counts.set(id, counts.get(id)! + 1)
      if (node.attrs.some(attr => attr.name === "data-docs-example")) {
        const data = node.attrs.filter(attr => attr.name.startsWith("data-docs-example") || attr.name === "data-docs-controls")
          .map(attr => [attr.name, attr.value]).sort(([a], [b]) => a!.localeCompare(b!))
        islands.push(JSON.stringify(["example", data]))
      }
      if (node.attrs.some(attr => attr.name === "data-docs-island")) {
        const attribute = (name: string) => node.attrs.find(attr => attr.name === name)?.value
        const slots = node.childNodes.filter(child => "attrs" in child && child.attrs.some(attr => attr.name === "data-docs-children")).length
        islands.push(JSON.stringify([node.tagName, attribute("data-docs-component"), attribute("data-docs-props"), attribute("data-docs-activation"), slots]))
      }
    }
    if ("childNodes" in node) node.childNodes.forEach(child => visit(child, islands, collectAnchors))
  }
  const rendered: string[] = []
  visit(parseFragment(html), rendered, true)
  if (interactive) {
    const original: string[] = []
    visit(parseFragment(artifact.html), original, false)
    if (JSON.stringify(original.sort()) !== JSON.stringify(rendered.sort()))
      throw new DocsError("DOCS_RENDERER_ISLAND", "A renderer changed a registered example, island or its child slot. Use renderDefault() to retain the activation boundary.", { source: artifact.provenance[0]?.source })
  }
  for (const [anchor, count] of counts) if (count !== 1)
    throw new DocsError("DOCS_RENDERER_ANCHOR", `Expected one rendered anchor #${anchor}, found ${count}.`, { source: artifact.provenance[0]?.source })
}
