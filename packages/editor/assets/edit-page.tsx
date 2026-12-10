import { SidebarEditor } from "./edit-sidebar.tsx"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { createMemo, createSignal, onCleanup, Show, untrack } from "solid-js"

type ProseTarget = { range: readonly [number, number]; depth?: number; value: string }
type FieldTarget = { range: readonly [number, number]; value: string; syntax: "yaml" | "heading" }
interface EditSource {
  file: string
  source: string
  revision: string
  prose: ProseTarget[]
  bodySections: string[]
  title?: FieldTarget
  description?: FieldTarget
}
type Request = <T>(operation: string, payload: unknown) => Promise<T>

export function openPageEditor(request: Request, close: () => void, host: HTMLElement) {
  const article = document.querySelector("#main")
  if (!article) return
  const route = location.pathname
  const container = document.createElement("div")
  container.className = "docs-dev-page-edit"
  host.append(container)
  const dirty = { current: () => false }
  let deferred = false
  const guard = new AbortController()
  const { signal } = guard
  window.addEventListener(
    "beforeunload",
    (event) => {
      if (dirty.current()) event.preventDefault()
    },
    { signal },
  )
  // Do not discard the editor on a background publication, even if an IDE
  // just changed the same page. The old revision stays pinned until save/cancel.
  window.addEventListener(
    "docs:dev-update",
    (event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      const update = event as CustomEvent<{ done(result: Promise<string | undefined>): void }>
      update.detail.done(Promise.resolve(undefined))
      deferred = true
    },
    { capture: true, signal },
  )
  const dispose = render(
    () => (
      <PageEditor
        article={article}
        request={request}
        route={route}
        dirty={dirty}
        finish={() => {
          close()
          if (deferred) location.reload()
        }}
      />
    ),
    container,
  )
  return () => {
    guard.abort()
    dispose()
    container.remove()
  }
}

function inlineField(
  article: Element,
  key: string,
  label: string,
  target: FieldTarget | undefined,
  update: (value: string) => void,
) {
  if (!target) return
  // Match the existing title/lead region. A custom layout or home hero can
  // render different data, so leave it read-only if the match is ambiguous.
  const selector = key === "title" ? "h1" : '.article-lead, [data-slot="docs-title"] .intro'
  const matches = Array.from(article.querySelectorAll<HTMLElement>(selector)).filter(
    (node) =>
      !node.closest('header.hero, header.article-head:not([data-slot="docs-title"])') &&
      !node.children.length &&
      node.textContent === target.value,
  )
  if (matches.length !== 1) return
  return inlineNode(matches[0]!, key, label, update)
}

function inlineNode(
  node: HTMLElement,
  key: string,
  label: string,
  update: (value: string) => void,
) {
  const originalText = node.textContent
  const originalAttributes = Object.fromEntries(
    ["contenteditable", "role", "aria-label", "data-docs-editor-field"].map((name) => [
      name,
      node.getAttribute(name),
    ]),
  )
  node.dataset.docsEditorField = key
  node.contentEditable = "plaintext-only"
  node.setAttribute("role", "textbox")
  node.setAttribute("aria-label", label)
  const controller = new AbortController()
  const { signal } = controller
  node.addEventListener(
    "beforeinput",
    (event) => {
      if (["insertParagraph", "insertLineBreak"].includes(event.inputType)) event.preventDefault()
    },
    { signal },
  )
  if (node instanceof HTMLAnchorElement)
    node.addEventListener("click", (event) => event.preventDefault(), { signal })
  let composing = false
  let previous = node.textContent ?? ""
  function commitInput() {
    // Typing ordinary text must not read layout or rewrite the active DOM.
    // Line wrappers are possible after pasting; preserve those spaces only then.
    const value = (node.childElementCount ? node.innerText : (node.textContent ?? "")).replace(
      /[\r\n]+/g,
      " ",
    )
    if (value === previous) return
    previous = value
    update(value)
  }
  node.addEventListener("compositionstart", () => (composing = true), { signal })
  node.addEventListener(
    "compositionend",
    () => {
      composing = false
      commitInput()
    },
    { signal },
  )
  node.addEventListener(
    "input",
    (event) => {
      if (!composing && !(event instanceof InputEvent && event.isComposing)) commitInput()
    },
    { signal },
  )
  return () => {
    controller.abort()
    for (const [name, value] of Object.entries(originalAttributes)) {
      if (value === null) node.removeAttribute(name)
      else node.setAttribute(name, value)
    }
    if (node.textContent !== originalText || node.childElementCount) node.textContent = originalText
  }
}

function outlineHash(href: string | null) {
  if (!href?.startsWith("#")) return undefined
  try {
    return decodeURIComponent(href)
  } catch {
    return href
  }
}

function mountProse(
  article: Element,
  targets: ProseTarget[],
  bodySections: string[],
  change: (target: ProseTarget, value: string) => void,
) {
  const cleanups: (() => void)[] = []
  const allowed = new Set(bodySections)
  const sections = Array.from(article.querySelectorAll<HTMLElement>(":scope > section[id]")).filter(
    (section) => allowed.has(section.id),
  )
  const counts = new Map<string, number>()
  const identity = (depth: number | undefined, value: string) => `${depth ?? 0}:${value}`
  for (const { depth, value } of targets) {
    const id = identity(depth, value)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  // Index native prose once, rather than scanning the article for every block.
  // A duplicate authored span or rendered match stays read-only.
  const rendered = new Map<string, { element: HTMLElement; node: HTMLElement } | null>()
  for (const section of sections) {
    const elements = Array.from(
      section.querySelectorAll<HTMLElement>(":scope > .prose > :is(p, h2, h3, h4, h5, h6)"),
    )
    const heading = section.querySelector<HTMLElement>(":scope > h2[id]")
    if (heading?.id && heading.id === section.getAttribute("aria-labelledby"))
      elements.push(heading)
    for (const element of elements) {
      const depth = element.tagName === "P" ? undefined : Number(element.tagName.slice(1))
      const node =
        element.children.length === 0
          ? element
          : depth
            ? element.querySelector<HTMLAnchorElement>(':scope > a[href^="#"]')
            : null
      if (!node || node.children.length) continue
      const id = identity(depth, node.textContent ?? "")
      rendered.set(id, rendered.has(id) ? null : { element, node })
    }
  }
  const outline = new Map<string, HTMLAnchorElement[]>()
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    '[data-docs-toc] a[href], [data-slot="docs-outline"] a[href], .outline a[href], [data-fumadocs-toc] a[href], .docs-outline-list a[href]',
  )) {
    const fragment = outlineHash(link.getAttribute("href"))
    if (!fragment) continue
    const links = outline.get(fragment)
    if (links) links.push(link)
    else outline.set(fragment, [link])
  }
  for (const target of targets) {
    const id = identity(target.depth, target.value)
    if (counts.get(id) !== 1) continue
    const match = rendered.get(id)
    if (!match) continue
    const { element, node } = match
    const href =
      target.depth &&
      (node.getAttribute("href") ??
        (element.id
          ? "#" + element.id
          : element.closest("section[id]")?.id
            ? "#" + element.closest("section[id]")!.id
            : undefined))
    const fragment = href ? outlineHash(href) : undefined
    const toc = (fragment ? (outline.get(fragment) ?? []) : []).flatMap((link) => {
      // Keep current anchors usable until the reviewed source is saved.
      const label = Array.from(link.childNodes).find(
        (item) => item.nodeType === Node.TEXT_NODE && item.textContent === target.value,
      )
      return label ? [label] : []
    })
    const dispose = inlineNode(
      node,
      target.depth ? "heading" : "paragraph",
      target.value,
      (value) => {
        change(target, value)
        for (const label of toc) label.textContent = value
      },
    )
    cleanups.push(() => {
      dispose()
      for (const label of toc) label.textContent = target.value
    })
  }
  return cleanups
}

function PageEditor(props: {
  article: Element
  request: Request
  route: string
  dirty: { current: () => boolean }
  finish(): void
}) {
  const [source, setSource] = createSignal<EditSource>()
  const [changes, setChanges] = createSignal<
    Record<
      number,
      { range: readonly [number, number]; syntax: "yaml" | "heading" | "prose"; text: string }
    >
  >({})
  const [status, setStatus] = createSignal("Loading local source…")
  const [busy, setBusy] = createSignal(false)
  const [editable, setEditable] = createSignal(0)
  const cleanups: (() => void)[] = []
  let closed = false
  onCleanup(() => {
    closed = true
    for (const cleanup of cleanups) cleanup()
  })
  const isDirty = createMemo(() => Object.keys(changes()).length > 0)
  untrack(() => (props.dirty.current = isDirty))

  function draft(target: FieldTarget | ProseTarget, text: string) {
    const syntax = "syntax" in target ? target.syntax : "prose"
    const key = target.range[0]
    setChanges((edits) => {
      const next = { ...edits }
      if (text === target.value) delete next[key]
      else next[key] = { range: target.range, syntax, text }
      return next
    })
  }
  function failure(error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error))
  }

  const loadSource = untrack(() =>
    props.request<EditSource>("inline-source", { route: props.route }),
  )
  void loadSource.then((current) => {
    if (closed) return
    for (const key of ["title", "description"] as const) {
      const target = current[key]
      if (!target) continue
      const dispose = inlineField(
        props.article,
        key,
        key === "title" ? "Title" : "Description",
        target,
        (value) => draft(target, value),
      )
      if (dispose) cleanups.push(dispose)
    }
    cleanups.push(...mountProse(props.article, current.prose, current.bodySections, draft))
    setEditable(cleanups.length)
    setSource(current)
    setStatus("")
  }, failure)

  async function save() {
    const current = source()
    if (!current || busy() || !isDirty()) return
    if (location.pathname !== props.route) {
      setStatus("Return to the edited page before saving this draft.")
      return
    }
    let candidate = current.source
    for (const {
      range: [from, to],
      text,
      syntax,
    } of Object.values(changes()).sort((a, b) => b.range[0] - a.range[0])) {
      if (
        syntax !== "yaml" &&
        (!text.trim() ||
          /[\r\n`*_<>\[\]\\{}#]|^\s*(?:[=~+-]|\d+[.)]\s)/.test(text) ||
          /&(?:[a-z][a-z\d]*|#(?:x[\da-f]+|\d+));/i.test(text))
      ) {
        setStatus("Use plain text for inline edits. For Markdown formatting, open Workbench.")
        return
      }
      const replacement = syntax === "yaml" ? JSON.stringify(text) : text.trim()
      candidate = candidate.slice(0, from) + replacement + candidate.slice(to)
    }
    const edit = { file: current.file, expected: current.revision, candidate }
    const fieldsInCanvas = props.article.querySelectorAll<HTMLElement>(
      '[data-docs-editor-field][contenteditable="plaintext-only"]',
    )
    for (const node of fieldsInCanvas) node.contentEditable = "false"
    setBusy(true)
    setStatus("Checking the document…")
    try {
      const { review } = await props.request<{ review: string }>("preview", edit)
      await props.request("apply", { ...edit, review })
      props.dirty.current = () => false
      props.finish()
    } catch (error) {
      failure(error)
      for (const node of fieldsInCanvas) node.contentEditable = "plaintext-only"
      setBusy(false)
    }
  }

  const shortcuts = new AbortController()
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "s" ||
        (event.target instanceof Element && event.target.closest("input, textarea, select"))
      )
        return
      event.preventDefault()
      void save()
    },
    { signal: shortcuts.signal },
  )
  onCleanup(() => shortcuts.abort())

  return (
    <section aria-label="Edit page" class="docs-dev-page-editor">
      <div class="docs-dev-page-edit-summary">
        <div class="docs-dev-page-edit-heading">
          <span>Editing page</span>
          <Show when={source()}>
            <small>
              {editable()
                ? "Click text to edit. Complex blocks stay read-only."
                : "This page has no editable plain text."}{" "}
              <Show when={!isDirty() && !editable()}>
                <a href="/__docs/workbench"> Open Workbench</a>
              </Show>
            </small>
          </Show>
        </div>
        <div class="docs-dev-page-edit-actions">
          <Button disabled={busy()} onClick={props.finish}>
            {isDirty() ? "Discard" : "Close"}
          </Button>
          <Button data-variant="solid" disabled={busy() || !isDirty()} onClick={() => void save()}>
            Save page
          </Button>
        </div>
      </div>
      <Show when={status()}>
        <p role="status">{status()}</p>
      </Show>
      <Show
        when={Array.from(document.querySelectorAll('[data-docs-nav="sidebar"]')).some((node) =>
          node.querySelector('a[aria-current="page"]'),
        )}
      >
        <SidebarEditor
          request={props.request}
          route={props.route}
          rename={() => {
            const title = props.article.querySelector<HTMLElement>(
              '[role="textbox"][aria-label="Title"]',
            )
            title?.focus()
            return title !== null
          }}
        />
      </Show>
    </section>
  )
}
