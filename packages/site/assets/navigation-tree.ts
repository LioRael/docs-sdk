type Disclosure = {
  trigger: Element
  panel: Element
  setOpen: (open: boolean) => void
  dispose: () => void
}

export const disclosures = new WeakMap<Element, Disclosure>()
const headerMenus = new WeakMap<Element, Element>()
const mountedHeaderMenus = new WeakSet<Element>()

export function retainHeaderMenu(fallback: Element, menu: Element) {
  headerMenus.set(fallback, menu)
  mountedHeaderMenus.add(menu)
}

function key(node: ChildNode) {
  if (!(node instanceof Element)) return String(node.nodeType)
  const switcher = node.getAttribute("data-docs-switcher")
  if (switcher)
    return [
      node.localName,
      switcher,
      node.getAttribute("data-docs-kind"),
      node.getAttribute("data-docs-preference-placement"),
      node.getAttribute("aria-label"),
    ].join(":")
  // A leaf already carries its route on the link. Match within this parent only,
  // leaving explicit placement keys on branches that retain disclosure state.
  const placement = node.getAttribute("data-docs-nav-key")
  if (placement === null && node.localName === "li" && node.firstElementChild?.localName === "a")
    return "link-item:" + node.firstElementChild.getAttribute("href")
  const disclosure = disclosures.get(node)
  const identity = placement ?? node.getAttribute("href") ?? ""
  return (disclosure ? "details" : node.localName) + ":" + identity
}

function remove(node: ChildNode) {
  if (node instanceof Element) {
    headerMenus.get(node)?.remove()
    for (const element of [node, ...node.querySelectorAll("[data-docs-nav-key]")].reverse())
      disclosures.get(element)?.dispose()
  }
  node.remove()
}

function update(current: ChildNode, next: ChildNode) {
  if (!(current instanceof Element) || !(next instanceof Element)) {
    if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue
    return
  }
  if (current.hasAttribute("data-docs-retain-choice")) return
  const disclosure = disclosures.get(current)
  const active = next.hasAttribute("data-docs-nav-active")
  if (active && !current.hasAttribute("data-docs-nav-active")) {
    if (disclosure) disclosure.setOpen(true)
    else if (current instanceof HTMLDetailsElement) current.open = true
  }
  for (const attr of Array.from(current.attributes)) {
    if (attr.name === "hidden" && headerMenus.has(current)) continue
    if (attr.name !== "open" && !next.hasAttribute(attr.name)) current.removeAttribute(attr.name)
  }
  for (const attr of Array.from(next.attributes)) {
    if (attr.name !== "open" && current.getAttribute(attr.name) !== attr.value)
      current.setAttribute(attr.name, attr.value)
  }
  if (disclosure) {
    const [summary, ...content] = Array.from(next.childNodes)
    patchChildren(disclosure.trigger, Array.from(summary!.childNodes))
    patchChildren(disclosure.panel, content)
  } else patchChildren(current, Array.from(next.childNodes))
}

export function patchChildren(parent: Element, next: ChildNode[]) {
  const available = new Map<string, ChildNode[]>()
  for (const node of parent.childNodes) {
    if (node instanceof Element && mountedHeaderMenus.has(node)) continue
    const id = key(node)
    const siblings = available.get(id)
    if (siblings) siblings.push(node)
    else available.set(id, [node])
  }
  const ordered = next.map((node) => {
    const existing = available.get(key(node))?.shift()
    if (!existing) return document.importNode(node, true)
    update(existing, node)
    return existing
  })
  for (const remaining of available.values()) for (const node of remaining) remove(node)
  let cursor = parent.firstChild
  for (const node of ordered) {
    if (node !== cursor) parent.insertBefore(node, cursor)
    const menu = node instanceof Element ? headerMenus.get(node) : undefined
    if (menu && menu !== node.nextSibling) node.after(menu)
    cursor = (menu ?? node).nextSibling
  }
}
