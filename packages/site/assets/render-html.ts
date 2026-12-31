import { parse, parseFragment, serialize, type DefaultTreeAdapterTypes } from "parse5"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"

import type { ExampleVariant } from "@docs-sdk-dev/core"
import type { OutlineContribution } from "@docs-sdk-dev/reader"

export function exampleInstallationOutline(
  html: string,
  headings: ReadonlySet<string>,
  title: string,
) {
  if (!html.includes("data-docs-example-installation")) return []
  const entries: OutlineContribution[] = []
  let index = 0
  function visit(parent: DefaultTreeAdapterTypes.ParentNode) {
    for (const node of parent.childNodes) {
      if (!("tagName" in node)) continue
      const attributes = new Map(node.attrs.map(({ name, value }) => [name, value]))
      const id = attributes.get("id")
      if (id && headings.has(id)) index++
      const anchor = attributes.get("data-docs-example-installation")
      if (anchor && !attributes.has("hidden"))
        entries.push({ anchor, text: title, kind: "heading", position: { index, level: 2 } })
      else if (!anchor) visit(node)
    }
  }
  visit(parseFragment(html))
  return entries
}

export const escapeAttribute = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")

/** Use published heading IDs for links without changing the article's anchor contract. */
export function linkArticleHeadings(
  html: string,
  enabled: boolean,
  scope: "fragment" | "sections" = "fragment",
) {
  if (!/<h[2-6]\b/i.test(html)) return html
  const fragment = parseFragment(html, { sourceCodeLocationInfo: true })
  const insertions: { offset: number; text: string }[] = []
  const interactive = new Set(["a", "button", "input", "select", "textarea", "details", "label"])
  function descendants(
    node: DefaultTreeAdapterTypes.ChildNode,
    match: (element: DefaultTreeAdapterTypes.Element) => boolean,
  ): boolean {
    return (
      "tagName" in node &&
      (match(node) || node.childNodes.some((child) => descendants(child, match)))
    )
  }
  function headingText(node: DefaultTreeAdapterTypes.ChildNode): string {
    if ("value" in node) return node.value
    return "tagName" in node ? node.childNodes.map(headingText).join("") : ""
  }
  function visit(parent: DefaultTreeAdapterTypes.ParentNode, inside = scope === "fragment") {
    for (const node of parent.childNodes) {
      if (!("tagName" in node)) continue
      if (!inside) {
        // React Site passes the page before preview markup is inserted. Only
        // semantic sections own published headings, never the surrounding shell.
        visit(
          node,
          node.attrs.some(({ name }) => name === "data-docs-context-section"),
        )
        continue
      }
      const id = node.attrs.find(({ name }) => name === "id")?.value
      const start = node.sourceCodeLocation?.startTag?.endOffset
      const end = node.sourceCodeLocation?.endTag?.startOffset
      if (!id || start === undefined || end === undefined || !/^h[2-6]$/.test(node.tagName)) {
        visit(node, true)
        continue
      }
      const section =
        scope === "sections" &&
        "attrs" in parent &&
        parent.attrs.find(({ name }) => name === "data-docs-context-section")?.value
      const href = anchorHref(section && id === section + "-heading" ? section : id)
      const hasLink = (match: (element: DefaultTreeAdapterTypes.Element) => boolean) =>
        node.childNodes.some((child) => descendants(child, match))
      if (
        hasLink(
          (element) =>
            element.tagName === "a" &&
            element.attrs.some((attr) => attr.name === "href" && attr.value === href),
        )
      )
        continue

      const safeHref = escapeAttribute(href)
      const link = `<a data-docs-heading-anchor="${safeHref}"${enabled ? ` href="${safeHref}"` : ""}`
      if (
        hasLink(
          (element) =>
            interactive.has(element.tagName) ||
            element.attrs.some(({ name }) => name === "tabindex" || name === "contenteditable"),
        )
      ) {
        const label = escapeAttribute("# " + (headingText(node).trim() || id))
        insertions.push({
          offset: end,
          text: `${link} data-docs-heading-permalink aria-label="${label}"></a>`,
        })
      } else {
        insertions.push({ offset: start, text: link + ">" }, { offset: end, text: "</a>" })
      }
    }
  }
  visit(fragment)
  // Preserve the original bytes outside headings, including serialized example attributes.
  let next = html.length
  const parts: string[] = []
  for (const { offset, text } of insertions.reverse()) {
    parts.push(html.slice(offset, next), text)
    next = offset
  }
  return html.slice(0, next) + parts.reverse().join("")
}

/**
 * Wrap each table so a wide one scrolls inside its own box instead of widening the page on narrow screens. The box is
 * focusable, so keyboard users can scroll it, and named, as focusable regions must be.
 */
export function scrollableTables(html: string, label: string, typeRows = false) {
  const wrapped: boolean[] = []
  return html.replace(/<table(?:\s[^>]*)?>|<\/table>/g, (tag) => {
    if (tag === "</table>") return wrapped.pop() ? tag + "</div>" : tag
    const wrap = !(typeRows && /\sdata-docs-type-table(?:=|[\s>])/.test(tag))
    wrapped.push(wrap)
    return wrap
      ? `<div class="table-scroll" role="region" tabindex="0" aria-label="${escapeAttribute(label)}">${tag}`
      : tag
  })
}

/**
 * Place each example's status markup right after the example a page embeds in its prose, found by the example name
 * the projection writes. Only a theme with ExampleStatus and recorded verification reach this.
 */
export function insertExampleStatus(html: string, statuses: ReadonlyMap<string, string>) {
  const fragment = parseFragment(html)
  let changed = false
  const visit = (parent: DefaultTreeAdapterTypes.ParentNode) => {
    for (let index = 0; index < parent.childNodes.length; index++) {
      const node = parent.childNodes[index]!
      if (!("tagName" in node)) continue
      const name = node.attrs.find(
        (attribute) => attribute.name === "data-docs-example-name",
      )?.value
      const status = name !== undefined ? statuses.get(name) : undefined
      if (status !== undefined) {
        const inserted = parseFragment(status).childNodes
        for (const child of inserted) child.parentNode = parent
        parent.childNodes.splice(index + 1, 0, ...inserted)
        index += inserted.length
        changed = true
        continue
      }
      visit(node)
    }
  }
  visit(fragment)
  return changed ? serialize(fragment) : html
}

function isPlainExampleCopy(nodes: readonly DefaultTreeAdapterTypes.ChildNode[]) {
  return nodes.every(
    (node) =>
      (node.nodeName === "#text" && "value" in node && !node.value.trim()) ||
      ("tagName" in node &&
        node.tagName === "p" &&
        node.attrs.length === 0 &&
        node.childNodes.every((child) => child.nodeName === "#text")),
  )
}

/** Remove only in-frame prose; rich alternatives are still part of the example's projection. */
export function usesSnapshotInsteadOfCopy(
  variants: readonly ExampleVariant[] | undefined,
  groupFallback: string | undefined,
  activeFallback?: readonly DefaultTreeAdapterTypes.ChildNode[],
) {
  const plain = (html: string | undefined) =>
    !html || isPlainExampleCopy(parseFragment(html).childNodes)
  return (
    (!activeFallback || isPlainExampleCopy(activeFallback)) &&
    plain(groupFallback) &&
    (!variants ||
      variants.every(
        (variant) =>
          !variant.resource &&
          variant.serverPreview !== false &&
          !variant.preview?.isolated &&
          variant.preview?.layout !== "code" &&
          // A live-only framework still needs its portable projection when readers switch to it.
          (variant.framework === undefined || variant.framework === "react") &&
          plain(variant.fallbackHtml),
      ))
  )
}

function stripExampleFallback<T extends { fallbackHtml?: string; markdown?: string }>({
  fallbackHtml: _html,
  markdown: _markdown,
  ...variant
}: T) {
  return variant
}

// Only native disclosure trees can be used before activation. Mixed demos stay inert.
function nativeFileTree(body: DefaultTreeAdapterTypes.Element) {
  let found = false
  function visit(node: DefaultTreeAdapterTypes.ChildNode, tree: boolean): boolean {
    if (!("attrs" in node)) return true
    const inside =
      tree ||
      node.attrs.some(
        ({ name }) => name === "data-docs-file-list" || name === "data-docs-native-details",
      )
    if (
      ![
        "div",
        "span",
        "ul",
        "ol",
        "li",
        "code",
        "strong",
        "em",
        "svg",
        "path",
        "g",
        "title",
        "rect",
        "circle",
      ].includes(node.tagName) &&
      !(inside && ["details", "summary", "a"].includes(node.tagName))
    )
      return false
    if (node.attrs.some(({ name }) => name === "contenteditable" || name === "tabindex"))
      return false
    if (node.tagName === "details") found = true
    return node.childNodes.every((child) => visit(child, inside))
  }
  return visit(body, false) && found
}

function markExampleSnapshot(nodes: readonly DefaultTreeAdapterTypes.ChildNode[]) {
  for (const child of nodes) {
    if (!("attrs" in child)) continue
    const snapshot = child.attrs.find(({ name }) => name === "data-docs-example-prerender")
    if (!snapshot) continue
    snapshot.value = "only"
    const body = child.childNodes.find(
      (node): node is DefaultTreeAdapterTypes.Element =>
        "attrs" in node &&
        node.attrs.some((attr) => attr.name === "class" && attr.value === "example-body"),
    )
    if (!body || !nativeFileTree(body)) continue
    child.attrs = child.attrs.filter(({ name }) => name !== "inert" && name !== "aria-hidden")
    for (const sibling of child.childNodes)
      if ("attrs" in sibling && sibling !== body) sibling.attrs.push({ name: "inert", value: "" })
  }
}

export function exampleSnapshotOnlyMarkup(html: string) {
  const fragment = parseFragment(html)
  markExampleSnapshot(fragment.childNodes)
  return serialize(fragment)
}

export function prepareExampleFrames(
  html: string,
  loading: string,
  preview: (attributes: Record<string, string>) => { frame: string; after?: string } | undefined,
) {
  if (!html.includes("data-docs-example-frame")) return html
  const fragment = html.startsWith("<html") ? parse(html) : parseFragment(html)
  const visit = (parent: DefaultTreeAdapterTypes.ParentNode) => {
    for (let index = 0; index < parent.childNodes.length; index++) {
      const node = parent.childNodes[index]!
      if (!("tagName" in node)) continue
      if (node.attrs.some(({ name }) => name === "data-docs-react-native")) continue
      const host = node.childNodes.find(
        (child) =>
          "tagName" in child && child.attrs.some(({ name }) => name === "data-docs-example"),
      )
      if (
        node.tagName === "div" &&
        host &&
        "tagName" in host &&
        node.attrs.some(({ name }) => name === "data-docs-example-frame")
      ) {
        node.attrs.push({ name: "data-docs-stable-example", value: "" })
        const [status] = parseFragment(
          `<p data-docs-example-loading role="status">${escapeAttribute(loading)}</p>`,
        ).childNodes
        const attributes = Object.fromEntries(host.attrs.map(({ name, value }) => [name, value]))
        const markup = preview(attributes)
        const nodes = markup ? parseFragment(markup.frame).childNodes : []
        const variants = attributes["data-docs-example-variants"]
          ? (JSON.parse(attributes["data-docs-example-variants"]) as ExampleVariant[])
          : undefined
        // A real first frame replaces portable prose, even while a browser module is loading.
        // Keep fallbacks for activation-only and mixed previews; Markdown is published separately.
        const fallback = node.childNodes.find(
          (child) =>
            "attrs" in child &&
            child.attrs.some(({ name }) => name === "data-docs-example-fallback"),
        )
        if (
          nodes.length &&
          usesSnapshotInsteadOfCopy(
            variants,
            attributes["data-docs-example-group-fallback"],
            fallback && "childNodes" in fallback ? fallback.childNodes : undefined,
          )
        ) {
          markExampleSnapshot(nodes)
          node.childNodes = node.childNodes.filter(
            (child) =>
              !(
                "attrs" in child &&
                child.attrs.some(({ name }) => name === "data-docs-example-fallback")
              ),
          )
          host.attrs = host.attrs.filter(({ name }) => name !== "data-docs-example-group-fallback")
          const serialized = host.attrs.find(({ name }) => name === "data-docs-example-variants")
          if (serialized && variants) {
            serialized.value = JSON.stringify(variants.map(stripExampleFallback))
          }
        }
        for (const child of [status!, ...nodes]) child.parentNode = node
        node.childNodes.unshift(status!, ...nodes)
        if (markup?.after) {
          const after = parseFragment(markup.after).childNodes
          for (const child of after) child.parentNode = parent
          parent.childNodes.splice(index + 1, 0, ...after)
          index += after.length
        }
      } else visit(node)
    }
  }
  visit(fragment)
  return serialize(fragment)
}

export function nativeHeadAdditions(html: string) {
  const fragment = parseFragment(html)
  fragment.childNodes = fragment.childNodes.filter((node) => {
    if (!("tagName" in node)) return true
    if (node.tagName === "title") return false
    const attributes = Object.fromEntries(
      node.attrs.map(({ name, value }) => [name, value.toLowerCase()]),
    )
    if (node.tagName === "link") {
      if (
        attributes.rel === "stylesheet" &&
        !Object.hasOwn(attributes, "data-docs-native-head-style")
      )
        node.attrs.push({ name: "data-docs-native-head-style", value: "" })
      return attributes.rel !== "canonical" && !Object.hasOwn(attributes, "hreflang")
    }
    if (node.tagName !== "meta") return true
    const name = attributes.name ?? ""
    return (
      !["description", "robots"].includes(name) &&
      !name.startsWith("twitter:") &&
      !attributes.property?.startsWith("og:")
    )
  })
  return serialize(fragment)
}

/** Keep the header search for layouts that did not render the dedicated search region. */
export function reconcileLayoutSearch(html: string) {
  if (!html.includes('data-docs-layout-search=""')) return html
  const fallback: { startOffset: number; endOffset: number }[] = []
  let placed = false
  function visit(parent: DefaultTreeAdapterTypes.ParentNode) {
    for (const node of parent.childNodes) {
      if (!("tagName" in node)) continue
      if (node.attrs.some(({ name }) => name === "data-docs-layout-search")) placed = true
      if (
        node.sourceCodeLocation &&
        node.attrs.some(({ name }) => name === "data-docs-header-search-fallback")
      )
        fallback.push(node.sourceCodeLocation)
      visit(node)
    }
  }
  visit(parse(html, { sourceCodeLocationInfo: true }))
  if (!placed) return html
  for (const { startOffset, endOffset } of fallback.toReversed())
    html = html.slice(0, startOffset) + html.slice(endOffset)
  return html
}
