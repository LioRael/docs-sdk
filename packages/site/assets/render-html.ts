import { parse, parseFragment, serialize, type DefaultTreeAdapterTypes } from "parse5"

export const escapeAttribute = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")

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

export function prepareExampleFrames(
  html: string,
  loading: string,
  preview: (attributes: Record<string, string>) => string,
) {
  if (!html.includes("data-docs-example-frame")) return html
  const fragment = parseFragment(html)
  const visit = (parent: DefaultTreeAdapterTypes.ParentNode) => {
    for (const node of parent.childNodes) {
      if (!("tagName" in node)) continue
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
        const nodes = parseFragment(preview(attributes)).childNodes
        for (const child of [status!, ...nodes]) child.parentNode = node
        node.childNodes.unshift(status!, ...nodes)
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
