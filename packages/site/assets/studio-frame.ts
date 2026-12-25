import type { OutlineItem } from "@docs-sdk-dev/core"
import { text } from "./studio-elements.tsx"

export type DraftPage = {
  title: string
  description?: string
  outline: OutlineItem[]
  sections: { id: string; title?: string; html: string }[]
  reduced?: boolean
}

// Only the saved site contributes a shell and styles. The preview document
// has no scripts, dev runtime, forms, remote assets or navigation privileges.
export async function previewShell(route: string, signal: AbortSignal) {
  const url = new URL(route, location.href)
  const failure = () => new Error(text("Unable to load the page layout.", "无法加载页面布局。"))
  if (url.origin !== location.origin) throw failure()
  const response = await fetch(url, { signal, mode: "same-origin", redirect: "error" })
  if (!response.ok) throw failure()
  const shell = new DOMParser().parseFromString(await response.text(), "text/html")
  if (!shell.getElementById("main")) throw failure()
  for (const node of shell.querySelectorAll(
    'script, base, iframe, object, embed, meta[http-equiv], link:not([rel="stylesheet"]), [data-docs-dev-runtime], #docs-dev-toolbar',
  ))
    node.remove()
  const base = shell.createElement("base")
  base.href = url.href
  shell.head.prepend(base)
  for (const style of shell.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
    if (!style.href || new URL(style.href, url).origin !== url.origin || style.disabled)
      style.remove()
  }
  return shell
}

// WebKit blocks even host-installed listeners in a scriptless frame. Keep
// links readable and scrollable without depending on a click handler to
// prevent navigation (which could also clear the editor's undo history).
function disableNavigation(root: Element) {
  for (const link of root.querySelectorAll("a, area")) {
    // Permalinks use the site's heading styles only while navigable.
    if (link.hasAttribute("data-docs-heading-anchor")) {
      link.replaceWith(...link.childNodes)
      continue
    }
    if (!link.hasAttribute("href") && !link.hasAttribute("xlink:href")) continue
    link.removeAttribute("href")
    link.removeAttribute("xlink:href")
    link.setAttribute("role", "link")
    link.setAttribute("aria-disabled", "true")
  }
  for (const form of root.querySelectorAll("form")) form.replaceWith(...form.childNodes)
}

function syncAppearance(root: HTMLElement) {
  const attributes = [
    "data-docs-theme",
    "data-docs-contrast",
    "data-docs-density",
    "data-docs-motion-reduced",
  ]
  function sync() {
    for (const name of attributes) {
      const value = document.documentElement.getAttribute(name)
      if (value === null) root.removeAttribute(name)
      else root.setAttribute(name, value)
    }
  }
  const observer = new MutationObserver(sync)
  observer.observe(document.documentElement, { attributeFilter: attributes })
  sync()
  return () => observer.disconnect()
}

// Load the editor's tokenizer only when the draft contains new or changed
// code. The preview itself runs no JavaScript.
const tokensUrl = "/__docs/workbench/code-tokens.js"
async function colorCode(code: Element) {
  const language = [...code.classList].find((name) => name.startsWith("language-"))?.slice(9)
  const source = code.textContent
  if (!language || !source || source.length > 24_000) return
  const tokens = await (
    import(/* @vite-ignore */ tokensUrl) as Promise<typeof import("./editor-code-tokens.ts")>
  ).catch(() => undefined)
  if (!tokens || !code.isConnected || source !== code.textContent) return
  const { docsSyntaxLight, docsSyntaxDark } = code.ownerDocument.documentElement.dataset
  const lines = tokens.editorCodeTokens(source, language, docsSyntaxLight, docsSyntaxDark)
  if (lines) code.innerHTML = lines.map((line) => tokens.highlightLine(line)).join("\n")
}

function decorate(section: Element, saved: Element, current: Element | undefined) {
  // Reuse the site's syntax tokens for unmodified fences without activating
  // a second editor or executing an authored example.
  const codes = [
    ...saved.querySelectorAll("pre > code"),
    ...(current?.querySelectorAll("pre > code:has(span)") ?? []),
  ]
  for (const code of section.querySelectorAll("pre > code")) {
    const match = codes.find(
      (node) =>
        node.className === code.className &&
        node.textContent?.trimEnd() === code.textContent?.trimEnd(),
    )
    const pre = code.parentElement!
    if (match)
      pre.replaceWith(
        (match.closest("[data-docs-code-frame]") ?? match.parentElement!).cloneNode(true),
      )
    else {
      const frame = section.ownerDocument.createElement("div")
      frame.dataset.docsCodeFrame = ""
      pre.tabIndex = 0
      pre.replaceWith(frame)
      frame.append(pre)
      void colorCode(code)
    }
  }
  for (const table of section.querySelectorAll("table")) {
    if (table.closest(".table-scroll")) continue
    const scroll = section.ownerDocument.createElement("div")
    scroll.className = "table-scroll"
    table.replaceWith(scroll)
    scroll.append(table)
  }
}

// The compact and desktop lists are independent copies of the same outline.
// Keep the shell's controls and custom groups intact when a draft changes.
function previewOutline(doc: Document) {
  const lists = [...doc.querySelectorAll<HTMLElement>("[data-docs-toc], .outline nav")].flatMap(
    (root) => {
      const links = [...root.querySelectorAll<HTMLAnchorElement>(":scope > a[data-level]")]
      const sample = links[0]
      if (!sample) return []
      const initial = links.map((link) => ({
        text: link.textContent,
        level: Number(link.dataset.level),
        hidden: link.hidden,
      }))
      return [{ root, links, sample, initial }]
    },
  )
  const grouped = [
    ...doc.querySelectorAll<HTMLAnchorElement>(
      ".docs-outline-list a[href^='#'], .sidebar-contents a[href^='#']",
    ),
  ].map((link) => ({ link, hash: link.hash, label: link.textContent }))
  return (entries?: OutlineItem[]) => {
    for (const { root, links, sample, initial } of lists) {
      const rows = entries ?? initial
      root.hidden =
        rows.every((row) => row.hidden) || (root.matches(".outline nav") && rows.length < 2)
      while (links.length > rows.length) links.pop()!.remove()
      for (const [index, row] of rows.entries()) {
        const link = links[index] ?? (sample.cloneNode(false) as HTMLAnchorElement)
        if (!links[index]) {
          root.append(link)
          links.push(link)
        }
        if (link.textContent !== row.text) link.textContent = row.text
        link.dataset.level = String(row.level)
        link.hidden = !!row.hidden
      }
    }
    for (const { link, hash, label } of grouped) {
      const item = entries?.find((entry) => "#" + encodeURIComponent(entry.anchor) === hash)
      link.textContent = item?.text ?? label
    }
  }
}
const prose = ":scope > section[id]"
const article = (doc: Document) =>
  doc.querySelector<HTMLElement>("#main > article:only-child") ?? doc.getElementById("main")
const targets = "h1, .article-lead, :scope > section > h2, .prose > *"

// Keep unchanged blocks mounted. In particular, typing below a table or
// code fence must not reset its horizontal scroll position or reload media.
function refresh(parent: Element, next: Element) {
  const current = [...parent.childNodes]
  const children = [...next.childNodes]
  let start = 0
  let end = current.length
  let limit = children.length
  while (start < end && start < limit && current[start]!.isEqualNode(children[start]!)) start++
  while (end > start && limit > start && current[end - 1]!.isEqualNode(children[limit - 1]!)) {
    end--
    limit--
  }
  const anchor = current[end] ?? null
  for (let i = start; i < Math.max(end, limit); i++) {
    const old = i < end ? current[i] : undefined
    const node = i < limit ? children[i] : undefined
    if (!node) old?.remove()
    else if (!old) parent.insertBefore(node, anchor)
    else if (!old.isEqualNode(node)) {
      // These elements belong to the preview document, a different realm.
      if (
        old.nodeType === 1 &&
        node.nodeType === 1 &&
        (old as Element).matches("section[id], div.prose") &&
        old.cloneNode(false).isEqualNode(node.cloneNode(false))
      ) {
        refresh(old as Element, node as Element)
      } else old.replaceWith(node)
    }
  }
}

function readingPosition(main: HTMLElement) {
  const host = document.getElementById("main")
  if (!host || !host.scrollTop) return
  const bounds = host.getBoundingClientRect()
  const y = bounds.top + bounds.height * 0.4
  const active = [...(CSS.highlights?.get("docs-studio-reference") ?? [])][0]?.startContainer
    .parentElement
  const source =
    active?.closest<HTMLElement>("[data-docs-editor-source]") ??
    [...host.querySelectorAll<HTMLElement>("[data-docs-editor-source]")].find(
      (node) => node.getBoundingClientRect().bottom > y,
    )
  if (!source) return
  const match = [...main.querySelectorAll<HTMLElement>("[data-docs-editor-source]")].find(
    (node) => node.dataset.docsEditorSource === source.dataset.docsEditorSource,
  )
  if (match) return [...main.querySelectorAll(targets)].findIndex((node) => node.contains(match))
}

function previewDocument(doc: Document) {
  const base = doc.head.querySelector("base")
  if (base) return base
  // Enter standards mode with a fixed, scriptless bootstrap. Navigating via
  // srcdoc (even to a blank page) clears the parent's undo history in WebKit.
  // No project markup or draft bytes ever go through the document writer.
  doc.open()
  doc.write("<!doctype html><title></title>")
  doc.close()
  // Firefox resolves 'self' against the empty frame while it is being
  // initialized. Allow only the origin of this local Studio, explicitly.
  const policy = doc.createElement("meta")
  const origin = location.origin
  policy.httpEquiv = "Content-Security-Policy"
  policy.content = `default-src 'none'; style-src ${origin} 'unsafe-inline'; font-src ${origin} data:; img-src ${origin} data: blob:; media-src ${origin}; form-action 'none'; base-uri ${origin}`
  // Keep one policy and base for the resident frame. Removing the base on
  // close would make WebKit fall back to a URL outside the allowed origin.
  const address = doc.createElement("base")
  doc.head.append(policy, address)
  return address
}

export function mountPreviewFrame(frame: HTMLIFrameElement, shell: Document, close: () => void) {
  const doc = frame.contentDocument
  if (!doc) return
  previewDocument(doc).href = shell.baseURI
  const layout = doc.documentElement
  for (const name of layout.getAttributeNames()) layout.removeAttribute(name)
  for (const { name, value } of shell.documentElement.attributes) layout.setAttribute(name, value)
  const assets = [...shell.head.querySelectorAll("link,style")].map((node) =>
    doc.importNode(node, true),
  )
  doc.head.append(...assets)
  const body = doc.importNode(shell.body, true)
  doc.body.replaceWith(body)
  const main = article(doc)
  if (!main) return
  const styles = [...layout.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
  const ready = new Promise<boolean>((resolve) => {
    const start = performance.now()
    function check() {
      if (!body.isConnected) return resolve(false)
      if (styles.every((style) => style.sheet)) return resolve(true)
      if (performance.now() - start > 5000) return resolve(false)
      requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  })
  const restoreTheme = syncAppearance(doc.documentElement)
  const updateOutline = previewOutline(doc)
  disableNavigation(layout)
  const saved = main.cloneNode(true) as HTMLElement
  const title = saved.querySelector("h1")?.textContent
  const pageLinks = [...doc.querySelectorAll('a[aria-current="page"]')].filter(
    (link) => link.childElementCount === 0 && link.textContent === title,
  )
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault()
      close()
    }
  }
  doc.addEventListener("keydown", escape)
  let displayed: DraftPage | undefined
  let focusIndex = readingPosition(main) ?? -1
  function follow() {
    const target = main!.querySelectorAll(targets)[focusIndex]
    const viewport = doc!.getElementById("main")
    if (!target || !viewport) return
    const bounds = target.getBoundingClientRect()
    const screen = viewport.getBoundingClientRect()
    const top = Math.max(0, screen.top)
    const bottom = Math.min(frame.clientHeight, screen.bottom)
    if (
      (bounds.top >= top && bounds.bottom <= bottom) ||
      (bounds.top < top && bounds.bottom > bottom)
    )
      return
    const offset = bounds.top - top - Math.max(12, (bottom - top - bounds.height) / 2)
    const scroller = /auto|scroll/.test(doc!.defaultView!.getComputedStyle(viewport).overflowY)
      ? viewport
      : doc!.defaultView!
    scroller.scrollBy({ top: offset, behavior: "instant" })
  }
  const observer = new ResizeObserver(follow)
  observer.observe(frame)
  void ready.then((styled) => {
    if (styled && body.isConnected) follow()
  })
  function show(page?: DraftPage) {
    if (page === displayed) return
    const next = saved.cloneNode(true) as HTMLElement
    const heading = next.querySelector("h1")
    if (page) {
      if (heading) heading.textContent = page.title
      const lead = next.querySelector(".article-lead")
      if (page.description) {
        const description = lead ?? doc!.createElement("p")
        description.className = "article-lead"
        description.textContent = page.description
        if (!lead) (heading?.closest(".article-title") ?? heading)?.after(description)
      } else lead?.remove()
      const sections = [...next.querySelectorAll(prose)]
      const blocks = page.sections.map((item) => {
        const section = sections.find((el) => el.id === item.id)
        const copy =
          (section?.cloneNode(false) as HTMLElement | undefined) ?? doc!.createElement("section")
        copy.id = item.id
        if (item.title) {
          const title = doc!.createElement("h2")
          title.textContent = item.title
          copy.append(title)
        }
        const body = doc!.createElement("div")
        body.className = "prose"
        const template = doc!.createElement("template")
        template.innerHTML = item.html
        template.content
          .querySelectorAll("script,style,iframe,object,embed,base,meta,link,form")
          .forEach((node) => node.remove())
        body.append(template.content)
        decorate(
          body,
          section ?? saved,
          [...main!.querySelectorAll(prose)].find((el) => el.id === item.id),
        )
        disableNavigation(body)
        copy.append(body)
        return copy
      })
      if (sections[0]) sections[0].before(...blocks)
      else (next.querySelector(".article-lead, .article-title") ?? heading)?.after(...blocks)
      for (const original of sections) original.remove()
    }
    const previous = [...main!.querySelectorAll(targets)]
    const elements = [...next.querySelectorAll(targets)]
    if (page) {
      const index = elements.findIndex(
        (element, i) => element.textContent?.trimEnd() !== previous[i]?.textContent?.trimEnd(),
      )
      if (index >= 0) focusIndex = index
    }
    const top = main!.scrollTop
    refresh(main!, next)
    main!.scrollTop = top
    for (const link of pageLinks) link.textContent = page?.title ?? title ?? ""
    updateOutline(page?.outline)
    follow()
    displayed = page
  }
  return {
    ready,
    show,
    dispose() {
      restoreTheme()
      observer.disconnect()
      doc.removeEventListener("keydown", escape)
      body.replaceWith(doc.createElement("body"))
      for (const asset of assets) asset.remove()
    },
  }
}
