import { parseFragment, type DefaultTreeAdapterTypes as HTML } from "parse5"
import { DocsError, type Artifact } from "@docs-sdk-dev/core"
import { anchorContractAttribute, artifactAnchors } from "./renderers.js"

function findAttribute(node: HTML.Node, name: string) {
  return "attrs" in node ? node.attrs.find(attr => attr.name === name)?.value : undefined
}

function assertAnchor(anchor: string, count: number, source?: string) {
  if (count !== 1) throw new DocsError("DOCS_RENDERER_ANCHOR", `Expected one rendered anchor #${anchor}, found ${count}.`, { source })
}

export function checkRenderedDocumentAnchors(html: string) {
  if (!html.includes(anchorContractAttribute + "=")) return
  const counts = new Map<string, number>()
  const scopes: { anchors: [anchor: string, source?: string][]; local: Map<string, number> }[] = []
  function visit(node: HTML.Node, local?: Map<string, number>) {
    const contract = findAttribute(node, anchorContractAttribute)
    if (contract !== undefined) {
      local = new Map()
      scopes.push({ anchors: JSON.parse(contract), local })
    }
    const id = findAttribute(node, "id")
    if (id) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
      local?.set(id, (local.get(id) ?? 0) + 1)
    }
    if ("childNodes" in node) for (const child of node.childNodes) visit(child, local)
  }
  visit(parseFragment(html))
  for (const { anchors, local } of scopes) {
    for (const [anchor, source] of anchors) {
      assertAnchor(anchor, local.get(anchor) ?? 0, source)
      assertAnchor(anchor, counts.get(anchor) ?? 0, source)
    }
    for (const id of local.keys()) assertAnchor(id, counts.get(id) ?? 0)
  }
}

export function checkRenderedContent(artifact: Artifact, html: string) {
  const anchors = artifactAnchors(artifact)
  const interactive = !!(artifact.islands?.length || artifact.embeddedExamples?.length)
  if (!anchors.length && !interactive) return
  const counts = new Map(anchors.map(anchor => [anchor, 0]))
  function visit(node: HTML.Node, islands: string[], collectAnchors: boolean) {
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
  for (const [anchor, count] of counts) assertAnchor(anchor, count, artifact.provenance[0]?.source)
}
