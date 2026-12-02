import { parseFragment, type DefaultTreeAdapterTypes } from "parse5"
import { DocsError, type Artifact } from "@docs-sdk-dev/core"

export function checkRenderedAnchors(artifact: Artifact, html: string) {
  const anchors = [...artifact.headings?.map(heading => heading.id) ?? [], ...artifact.anchors ?? []]
  if (!anchors.length) return
  const counts = new Map(anchors.map(anchor => [anchor, 0]))
  function visit(node: DefaultTreeAdapterTypes.Node) {
    if ("attrs" in node) {
      const id = node.attrs.find(attr => attr.name === "id")?.value
      if (id && counts.has(id)) counts.set(id, counts.get(id)! + 1)
    }
    if ("childNodes" in node) node.childNodes.forEach(visit)
  }
  visit(parseFragment(html))
  for (const [anchor, count] of counts) if (count !== 1)
    throw new DocsError("DOCS_RENDERER_ANCHOR", `Expected one rendered anchor #${anchor}, found ${count}.`, { source: artifact.provenance[0]?.source })
}
