import {
  type ComponentTarget,
  type PageValues,
  type Properties,
  propKey,
  readValues,
} from "./studio-arrangement.ts"

const callouts: Record<string, string> = {
  info: "note",
  note: "note",
  warn: "warning",
  warning: "warning",
  error: "danger",
  danger: "danger",
  success: "tip",
  tip: "tip",
  idea: "tip",
  important: "important",
}

type Binding = { target: ComponentTarget; element: HTMLElement; label?: HTMLElement }

// Bind only when all visible instances agree with their source. A custom view,
// a filtered block, or a second projection must never retarget a neighboring card.
export function pageBindings(model: Properties, article: HTMLElement) {
  const values = readValues(model)
  const bindings: Binding[] = []
  function bind(name: string, selector: string, labelSelector: string, field: string) {
    const targets = model.components.filter((target) => target.component === name)
    if (!targets.length) return
    const elements = Array.from(article.querySelectorAll<HTMLElement>(selector)).filter((node) => {
      // Empty folders have no disclosure. Their projected labels still end in a slash.
      if (name === "File" || name === "Folder")
        return node.textContent.trimEnd().endsWith("/") === (name === "Folder")
      return true
    })
    if (elements.length !== targets.length) return
    const group: Binding[] = []
    for (const [index, target] of targets.entries()) {
      const element = elements[index]!
      const label =
        (labelSelector ? element.querySelector<HTMLElement>(labelSelector) : element) ?? undefined
      const expected = values[propKey(target, field)]
      if (
        expected &&
        label?.textContent?.trim() !== expected.trim() + (name === "Folder" ? "/" : "")
      )
        return
      if (
        name === "Release" &&
        element.querySelector("time")?.dateTime !== values[propKey(target, "date")]
      )
        return
      if (
        name === "Callout" &&
        (callouts[values[propKey(target, "type")]!] ?? "") !==
          (element.dataset.docsCalloutType ?? "")
      )
        return
      group.push({ element, label, target })
    }
    bindings.push(...group)
  }
  bind("Callout", "[data-docs-callout]", ":scope > [data-docs-callout-title] strong", "title")
  bind("Card", "[data-docs-cards] > li", "strong, a", "title")
  bind(
    "Accordion",
    "[data-docs-accordions] [data-slot=accordion-trigger], [data-docs-accordions] > details > summary > strong",
    "",
    "title",
  )
  bind("Tab", ":is([data-docs-content-tabs], [data-docs-tabs]) [role=tab]", "", "title")
  // The default file tree and changelog render as semantic lists. Accept
  // only complete, matching sequences and leave ambiguous lists unbound.
  const leaf = "[data-docs-file-list] li > code:only-child:not(:empty)"
  bind("File", leaf, "", "name")
  bind("Folder", leaf + ", [data-docs-file-list] summary", "", "name")
  bind("Release", "li > p:first-child:has(> strong + time[datetime])", ":scope > strong", "version")
  return bindings
}

export function pickOnPage(bindings: Binding[], pick: (target: ComponentTarget) => void) {
  const events = new AbortController()
  for (const { element, target } of bindings) {
    element.dataset.docsPickBlock = ""
    element.addEventListener(
      "click",
      (event) => {
        if (
          !(event.target instanceof Element) ||
          element !== event.target.closest("[data-docs-pick-block]")
        )
          return
        event.preventDefault()
        event.stopImmediatePropagation()
        pick(target)
      },
      { capture: true, signal: events.signal },
    )
  }
  return () => {
    events.abort()
    for (const { element } of bindings) delete element.dataset.docsPickBlock
  }
}

// Patch text nodes only, never HTML or live URLs. Undo each change against
// the same nodes so editor history, sidebar portals and reading position survive.
export function projectPage(
  model: Properties,
  original: PageValues,
  values: PageValues,
  article: HTMLElement,
  bindings: Binding[],
) {
  const restore: (() => void)[] = []
  function replace(node: Node | null | undefined, value: string) {
    if (!node || node.nodeType !== Node.TEXT_NODE || value === node.nodeValue) return
    const saved = node.nodeValue
    node.nodeValue = value
    restore.push(() => {
      if (node.nodeValue === value) node.nodeValue = saved
    })
  }
  function simple(node: Element | undefined | null, text: string) {
    if (!node || node.childElementCount) return
    const nodes = Array.from(node.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE)
    if (nodes.length === 1) replace(nodes[0], text)
  }
  function hide(node: HTMLElement | null) {
    if (!node || node.hidden) return
    node.dataset.docsArrangeHidden = ""
    restore.push(() => {
      delete node.dataset.docsArrangeHidden
    })
  }
  const title = article.querySelector("h1")
  if (values.title !== original.title) simple(title, values.title!)
  if (values.description !== original.description) {
    const lead = article.querySelector<HTMLElement>(
      '.article-lead, [data-slot="docs-title"] .intro',
    )
    if (lead) {
      if (values.description) simple(lead, values.description)
      else hide(lead)
    } else if (title && values.description) {
      const added = document.createElement("p")
      added.className = "article-lead"
      added.textContent = values.description
      ;(title.closest(".article-title") ?? title).after(added)
      restore.push(() => added.remove())
    }
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[aria-current="page"]')) {
    if (link.pathname !== model.page.route || !link.closest("nav, aside, [data-docs-nav]")) continue
    if (values.title !== original.title && link.textContent?.trim() === model.page.title)
      simple(link, values.title!)
    if (values.hidden === "true" && original.hidden !== "true") hide(link.closest("li") ?? link)
  }
  for (const [name, selector] of [
    ["sidebar", '[data-docs-nav="sidebar"], [data-docs-nav="mobile-sidebar"]'],
    ["toc", "[data-docs-toc], [data-docs-compact-outline]"],
    ["outlineActions", ".outline-actions, [data-slot=docs-outline-actions]"],
  ] as const) {
    if (values[name] === "false" && original[name] !== "false")
      for (const el of document.querySelectorAll<HTMLElement>(selector)) hide(el)
  }
  for (const { element, label, target } of bindings) {
    const key = propKey(target, "title")
    if (target.component === "Callout") {
      const typeKey = propKey(target, "type")
      const type = callouts[values[typeKey]!]
      if (original[typeKey] !== values[typeKey]) {
        const initial = element.getAttribute("data-docs-callout-type")
        if (type) element.dataset.docsCalloutType = type
        else delete element.dataset.docsCalloutType
        restore.push(() => {
          if (initial === null) delete element.dataset.docsCalloutType
          else element.dataset.docsCalloutType = initial
        })
      }
      if (original[typeKey] !== values[typeKey] || original[key] !== values[key]) {
        const title = values[key] || (type && type[0]!.toUpperCase() + type.slice(1))
        if (!title) hide(label?.parentElement ?? null)
        else if (label) simple(label, title)
        else {
          const heading = document.createElement("p")
          heading.dataset.docsCalloutTitle = ""
          const strong = document.createElement("strong")
          strong.textContent = title
          heading.append(strong)
          element.prepend(heading)
          restore.push(() => heading.remove())
        }
      }
    } else if (target.component === "Folder" || target.component === "File") {
      const name = propKey(target, "name")
      if (values[name] !== original[name])
        simple(
          label?.querySelector("code") ?? label,
          values[name] + (target.component === "Folder" ? "/" : ""),
        )
    } else if (target.component === "Release") {
      const version = propKey(target, "version")
      const date = propKey(target, "date")
      if (values[version] !== original[version]) simple(label, values[version]!)
      const time = element.querySelector("time")
      if (time && values[date] !== original[date]) {
        simple(time, values[date]!)
        time.dateTime = values[date]!
        restore.push(() => {
          time.dateTime = original[date]!
        })
      }
    } else {
      if (original[key] !== values[key]) simple(label, values[key]!)
      const description = propKey(target, "description")
      if (label && values[description] !== original[description]) {
        const text = values[description]
        const current = label.nextElementSibling
        if (!original[description] && text) {
          const added = document.createElement("span")
          added.dataset.docsCardDescription = ""
          added.textContent = " " + text
          label.after(added)
          restore.push(() => added.remove())
        } else if (
          current instanceof HTMLElement &&
          current.hasAttribute("data-docs-card-description") &&
          current.textContent.trim() === original[description]?.trim()
        ) {
          if (text) simple(current, " " + text)
          else hide(current)
        }
      }
    }
  }
  return () => {
    for (const undo of restore.reverse()) undo()
  }
}
