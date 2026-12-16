import { parseFragment, type DefaultTreeAdapterTypes as HTML } from "parse5"
import { DocsError } from "@docs-sdk-dev/reader"
import type { Artifact } from "@docs-sdk-dev/core"
import {
  anchorContractAttribute,
  artifactAnchors,
  nativeBodyAttribute,
  nativeViewAnchorContractAttribute,
} from "./renderers.js"

function findAttribute(node: HTML.Node, name: string) {
  return "attrs" in node ? node.attrs.find((attr) => attr.name === name)?.value : undefined
}

function hiddenMarkup(node: HTML.Node) {
  return (
    findAttribute(node, "hidden") !== undefined ||
    findAttribute(node, "inert") !== undefined ||
    findAttribute(node, "aria-hidden") === "true" ||
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(
      findAttribute(node, "style") ?? "",
    )
  )
}

function assertAnchor(anchor: string, count: number, source?: string) {
  if (count !== 1)
    throw new DocsError(
      "DOCS_RENDERER_ANCHOR",
      `Expected one rendered anchor #${anchor}, found ${count}.`,
      { source },
    )
}

export function checkRenderedDocumentAnchors(html: string) {
  if (
    !html.includes(anchorContractAttribute + "=") &&
    !html.includes(nativeViewAnchorContractAttribute + "=")
  )
    return
  const counts = new Map<string, number>()
  const scopes: { anchors: [anchor: string, source?: string][]; local: Map<string, number> }[] = []
  type NativeScope = {
    source: string
    headings: string[]
    anchors: string[]
    seen: string[]
    visible: boolean
    bodies: number
  }
  const native: NativeScope[] = []
  function visit(
    node: HTML.Node,
    local?: Map<string, number>,
    view?: NativeScope,
    hidden = false,
    authoredBody = false,
  ) {
    hidden ||= hiddenMarkup(node) && findAttribute(node, "role") !== "tabpanel"
    const nativeContract = findAttribute(node, nativeViewAnchorContractAttribute)
    if (nativeContract !== undefined) {
      view = {
        ...(JSON.parse(nativeContract) as Pick<NativeScope, "source" | "headings" | "anchors">),
        seen: [],
        visible: !hidden,
        bodies: 0,
      }
      native.push(view!)
    }
    if (view && !hidden && findAttribute(node, nativeBodyAttribute) !== undefined) {
      view.bodies++
      authoredBody = true
    }
    const contract = findAttribute(node, anchorContractAttribute)
    if (contract !== undefined) {
      local = new Map()
      scopes.push({ anchors: JSON.parse(contract) as (typeof scopes)[number]["anchors"], local })
    }
    const id = findAttribute(node, "id")
    if (id) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
      if (!hidden) local?.set(id, (local.get(id) ?? 0) + 1)
      if (view && (!hidden || authoredBody)) view.seen.push(id)
    }
    if ("childNodes" in node)
      for (const child of node.childNodes) visit(child, local, view, hidden, authoredBody)
  }
  visit(parseFragment(html))
  for (const { anchors, local } of scopes) {
    for (const [anchor, source] of anchors) {
      assertAnchor(anchor, local.get(anchor) ?? 0, source)
      assertAnchor(anchor, counts.get(anchor) ?? 0, source)
    }
    for (const id of local.keys()) assertAnchor(id, counts.get(id) ?? 0)
  }
  for (const { source, headings, anchors, seen, visible, bodies } of native) {
    const ordered = new Set(headings)
    if (
      !visible ||
      bodies !== 1 ||
      headings.join("\0") !== seen.filter((id) => ordered.has(id)).join("\0")
    )
      throw new DocsError(
        "DOCS_NATIVE_VIEW_CONTENT",
        "Render the published semantic body once, visibly, in its authored heading order.",
        { source },
      )
    const local = new Map<string, number>()
    for (const id of seen) local.set(id, (local.get(id) ?? 0) + 1)
    for (const id of [...headings, ...anchors]) {
      assertAnchor(id, local.get(id) ?? 0, source)
      assertAnchor(id, counts.get(id) ?? 0, source)
    }
  }
}

export function checkRenderedContent(artifact: Artifact, html: string) {
  const anchors = artifactAnchors(artifact)
  const interactive = !!(artifact.islands?.length || artifact.embeddedExamples?.length)
  if (!anchors.length && !interactive) return
  const counts = new Map(anchors.map((anchor) => [anchor, 0]))
  const visible = new Set<string>()
  function visit(node: HTML.Node, islands: string[], collectAnchors: boolean, hidden = false) {
    hidden ||= hiddenMarkup(node) && findAttribute(node, "role") !== "tabpanel"
    if ("attrs" in node) {
      const id = node.attrs.find((attr) => attr.name === "id")?.value
      if (collectAnchors && id && counts.has(id)) {
        counts.set(id, counts.get(id)! + 1)
        if (!hidden) visible.add(id)
      }
      if (node.attrs.some((attr) => attr.name === "data-docs-example")) {
        const data = node.attrs
          .filter(
            (attr) =>
              attr.name.startsWith("data-docs-example") ||
              attr.name === "data-docs-controls" ||
              attr.name === "data-docs-preload",
          )
          .map((attr) => [attr.name, attr.value])
          .sort(([a], [b]) => a!.localeCompare(b!))
        islands.push(JSON.stringify(["example", data]))
      }
      if (node.attrs.some((attr) => attr.name === "data-docs-island")) {
        const attribute = (name: string) => node.attrs.find((attr) => attr.name === name)?.value
        const slots = node.childNodes.filter(
          (child) =>
            "attrs" in child && child.attrs.some((attr) => attr.name === "data-docs-children"),
        ).length
        islands.push(
          JSON.stringify([
            node.tagName,
            attribute("data-docs-component"),
            attribute("data-docs-props"),
            attribute("data-docs-activation"),
            attribute("data-docs-preload"),
            slots,
          ]),
        )
      }
    }
    if ("childNodes" in node)
      node.childNodes.forEach((child) => visit(child, islands, collectAnchors, hidden))
  }
  const rendered: string[] = []
  visit(parseFragment(html), rendered, true)
  if (interactive) {
    const original: string[] = []
    visit(parseFragment(artifact.html), original, false)
    if (JSON.stringify(original.sort()) !== JSON.stringify(rendered.sort()))
      throw new DocsError(
        "DOCS_RENDERER_ISLAND",
        "A renderer changed a registered example, island or its child slot. Use renderDefault() to retain the activation boundary.",
        { source: artifact.provenance[0]?.source },
      )
  }
  for (const [anchor, count] of counts) {
    assertAnchor(anchor, count, artifact.provenance[0]?.source)
    if (!visible.has(anchor))
      throw new DocsError("DOCS_RENDERER_ANCHOR", `Rendered anchor #${anchor} is hidden.`, {
        source: artifact.provenance[0]?.source,
      })
  }
}

/** Search may cite visible, explicitly anchored headings from a static native view. */
export function staticNativeHeadings(html: string) {
  if (html.length > 1_000_000 || !html.includes("data-docs-native-view")) return []
  const counts = new Map<string, number>()
  const headings: { anchor: string; text: string }[] = []
  const ignored = new Set(["script", "style", "template", "noscript", "details"])
  function text(node: HTML.Node): string {
    if (hiddenMarkup(node) || ("tagName" in node && ignored.has(node.tagName))) return ""
    if ("value" in node) return node.value
    return "childNodes" in node ? node.childNodes.map(text).join("") : ""
  }
  function visit(node: HTML.Node, insideView = false, visible = true) {
    const anchor = findAttribute(node, "id")
    if (anchor) counts.set(anchor, (counts.get(anchor) ?? 0) + 1)
    if ("tagName" in node) {
      visible &&= !hiddenMarkup(node) && !ignored.has(node.tagName)
      insideView ||= findAttribute(node, "data-docs-native-view") !== undefined
      if (
        visible &&
        insideView &&
        headings.length < 32 &&
        anchor &&
        /^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/.test(anchor) &&
        /^h[1-6]$/.test(node.tagName)
      ) {
        const label = text(node).replace(/\s+/g, " ").trim().slice(0, 180)
        if (label) headings.push({ anchor, text: label })
      }
    }
    if ("childNodes" in node) for (const child of node.childNodes) visit(child, insideView, visible)
  }
  visit(parseFragment(html))
  return headings.filter((heading) => counts.get(heading.anchor) === 1)
}
