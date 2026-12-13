export type FenceTarget = {
  line: number
  math?: boolean
  range: readonly [number, number]
  value: string
}

export type FenceRegion = {
  kind: "fence"
  node: HTMLElement
  target: FenceTarget
  restore(): void
}

// One native edit keeps the whole insertion together for undo and never
// turns a newline into another block-level <code> element.
export function insertCodeText(doc: Document, value: string) {
  const text = doc.createElement("span")
  text.textContent = value.replace(/\r\n?/g, "\n")
  return doc.execCommand("insertHTML", false, text.innerHTML)
}

function fragmentText(pre: HTMLElement, range: Range) {
  // Highlighted source uses text newlines. Only native hard breaks need
  // conversion, so a large untouched example need not clone any token spans.
  if (!pre.querySelector("br")) return range.toString()
  const content = range.cloneContents()
  for (const br of content.querySelectorAll("br")) br.replaceWith("\n")
  return content.textContent
}

const closers = new Map([
  ["{", "}"],
  ["[", "]"],
  ["(", ")"],
])

export function breakCodeLine(pre: HTMLElement, selection: Selection) {
  const doc = pre.ownerDocument
  const edit = selection.getRangeAt(0)
  const side = doc.createRange()
  side.selectNodeContents(pre)
  side.setEnd(edit.startContainer, edit.startOffset)
  const before = fragmentText(pre, side)
  const line = before.slice(before.lastIndexOf("\n") + 1)
  const indent = /^[ \t]*/.exec(line)![0]
  const closer = closers.get(line.trimEnd().at(-1) ?? "")
  if (!indent && !closer) return doc.execCommand("insertLineBreak")

  let tail = ""
  if (closer) {
    side.selectNodeContents(pre)
    side.setStart(edit.endContainer, edit.endOffset)
    if (fragmentText(pre, side).startsWith(closer)) tail = "\n" + indent
  }
  const level = closer ? (indent.includes("\t") ? "\t" : "  ") : ""
  if (!insertCodeText(doc, "\n" + indent + level + tail)) return false
  // Highlighting can split brackets across token spans. Move within the
  // inserted text, leaving the existing closer and its styling untouched.
  if (tail) {
    const { focusNode, focusOffset } = selection
    if (focusNode instanceof Text && focusOffset >= tail.length)
      selection.collapse(focusNode, focusOffset - tail.length)
    else for (let i = 0; i < tail.length; i++) selection.modify("move", "backward", "character")
  }
  return true
}

/** Preserve the highlighter's spans. Only authored text and native line breaks are source. */
export function codeText(pre: HTMLElement, visit?: (node: Text, offset: number) => void) {
  let value = ""
  function read(parent: Element) {
    for (const child of parent.childNodes) {
      if (child instanceof Text) {
        visit?.(child, value.length)
        value += child.data
      } else if (child instanceof Element && child.matches("br")) {
        // The last BR holds the caret on an otherwise empty line.
        if (child !== parent.lastChild || (parent !== pre && parent !== pre.firstElementChild))
          value += "\n"
      } else if (child instanceof Element && child.matches("code, span, font[color]")) {
        // Chromium wraps replacement text in a font element to preserve the syntax color.
        read(child)
      } else if (child.nodeType !== Node.COMMENT_NODE)
        throw new Error("Unexpected code markup. Undo the change before saving.")
    }
  }
  if (pre.querySelectorAll(":scope > code").length > 1)
    throw new Error("The code block was split. Undo the change before saving.")
  read(pre)
  return value
}

export function bindFences(
  article: HTMLElement,
  allowed: ReadonlySet<string>,
  revision: string,
  targets: readonly FenceTarget[],
): FenceRegion[] {
  if (!targets.length) return []
  const candidates = new Map<string, HTMLElement | null>()
  for (const pre of article.querySelectorAll<HTMLElement>(
    ":scope > section[id] > .prose > pre[data-docs-editor-source], :scope > section[id] > .prose > :is(figure, [data-docs-code-frame]) > pre[data-docs-editor-source]",
  )) {
    const stamp = pre.getAttribute("data-docs-editor-source")!
    candidates.set(stamp, candidates.has(stamp) ? null : pre)
  }
  const regions: FenceRegion[] = []
  for (const target of targets) {
    const node = candidates.get(revision + ":" + target.line)
    const code = node?.querySelector(":scope > code:only-child")
    if (
      !node ||
      !code ||
      !allowed.has(node.closest("section[id]")!.id) ||
      node.matches("[data-docs-twoslash], [data-docs-decorated-code]") ||
      code.querySelector(":not(span)") ||
      code.textContent !== (target.value ? target.value + "\n" : "")
    )
      continue

    // Markdown adds one display newline. Keep real trailing blank lines, and
    // restore the exact reading DOM if the editor is closed without saving.
    const last = code.lastChild
    if (target.value) {
      if (!(last instanceof Text) || !last.data.endsWith("\n")) continue
      last.deleteData(last.length - 1, 1)
    }
    const placeholder = !target.value ? node.ownerDocument.createElement("br") : undefined
    if (placeholder) code.append(placeholder)
    regions.push({
      kind: "fence",
      node,
      target,
      restore() {
        placeholder?.remove()
        if (target.value && last instanceof Text && last.isConnected) last.appendData("\n")
      },
    })
  }
  return regions
}

export function fenceReplacement(source: string, { node, target }: FenceRegion) {
  return writeFenceSource(source, target, codeText(node))
}

export function writeFenceSource(source: string, target: FenceTarget, value: string) {
  if (value === target.value) return
  const raw = source.slice(...target.range)
  const eol = raw.includes("\r\n") ? "\r\n" : "\n"
  const opening = raw.slice(0, raw.indexOf("\n") + 1)
  const closing = raw.slice(raw.lastIndexOf("\n") + 1)
  return writeFence(opening, closing, value, eol)
}

export const draftFence = /^(?:\x60{3}|~{3})(?!mermaid$)[a-z0-9_+-]{0,32}$/i

export function draftFenceText(node: HTMLElement, eol: string) {
  const prefix = node.getAttribute("data-docs-editor-fence")
  if (!prefix || !draftFence.test(prefix)) throw new Error("Unexpected code fence.")
  return writeFence(prefix + eol, prefix.slice(0, 3), codeText(node), eol)
}

function writeFence(opening: string, closing: string, value: string, eol: string) {
  const marker = opening[0]!
  let width = opening.match(/^[`~]+/)![0].length
  // Pasting a closing fence into an example must never escape into the page.
  for (const line of value.split("\n")) {
    const run = /^ {0,3}(`+|~+)[ \t]*$/.exec(line)?.[1]
    if (run?.startsWith(marker)) width = Math.max(width, run.length + 1)
  }
  const resize = (line: string) => line.replace(/`+|~+/, (run) => run.padEnd(width, marker))
  const content = value ? value.replaceAll("\n", eol) + eol : ""
  return resize(opening) + content + resize(closing)
}
