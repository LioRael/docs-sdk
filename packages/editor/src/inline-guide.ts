import { commitInline, inlineAnchor, inlineCompletion } from "./markdown-input.ts"
import { caretBox } from "./selection-motion.ts"
import { textPairs } from "./paired-input.ts"

const stopSelector = "[data-docs-editor-stop]"
const markSelector = "em, strong, b, i, s, del, strike, code"
const highlightName = "docs-editor-inline-completion"

export function mountInlineGuide(
  article: HTMLElement,
  signal: AbortSignal,
  unavailable: () => boolean,
  perform: (event: Event, command: () => boolean) => void,
  leave: (edge: HTMLElement, anchor?: boolean) => void,
) {
  const doc = article.ownerDocument
  const view = doc.defaultView!
  const guide = doc.createElement("div")
  const closer = doc.createElement("span")
  const key = doc.createElement("kbd")
  guide.className = "docs-dev-inline-guide"
  guide.setAttribute("aria-hidden", "true")
  guide.hidden = true
  guide.append(closer, key)
  doc.body.append(guide)
  let frame: number | undefined
  let dismissed: { node: Node; offset: number; value: string | null } | undefined

  function context() {
    const selection = doc.getSelection()
    const node = selection?.focusNode
    if (!selection?.isCollapsed || !node || doc.activeElement !== article || unavailable()) return
    const offset = selection.focusOffset
    if (
      dismissed?.node === node &&
      dismissed.offset === offset &&
      dismissed.value === node.nodeValue
    )
      return
    const parent = node instanceof HTMLElement ? node : node.parentElement
    if (!parent || !article.contains(parent) || parent.closest('[contenteditable="false"], pre, a'))
      return

    const mark = parent.closest(markSelector)
    const edge = mark?.nextElementSibling
    if (edge instanceof HTMLElement && edge.matches(stopSelector))
      return { selection, label: "Tab", run: undefined, apply: () => (leave(edge, true), true) }

    const previous =
      node instanceof Text &&
      node.data === inlineAnchor &&
      offset === 1 &&
      parent.matches(stopSelector)
        ? parent
        : node instanceof Element
          ? node.childNodes.item(offset - 1)
          : offset === 0
            ? node.previousSibling
            : null
    if (previous instanceof HTMLElement && previous.matches(stopSelector)) {
      const mark = previous.previousElementSibling
      if (mark?.matches(markSelector)) {
        let end: Node = mark
        while (end.lastChild) end = end.lastChild
        return {
          selection,
          label: "Shift Tab",
          run: undefined,
          apply: () => {
            selection.collapse(end, end.nodeType === Node.TEXT_NODE ? end.textContent!.length : 0)
            return true
          },
        }
      }
    }

    if (!(node instanceof Text) || mark || !parent.closest(".prose")) return
    const run = inlineCompletion(node, offset)
    if (run)
      return {
        selection,
        label: "Tab",
        run,
        apply: () => commitInline(run, (edge) => leave(edge, true))(selection),
      }

    for (const [open, close] of textPairs(node.data)) {
      if (offset <= open || offset > close + 1) continue
      const inside = offset <= close
      return {
        selection,
        label: inside ? "Tab" : "Shift Tab",
        run: undefined,
        apply: () => (selection.collapse(node, inside ? close + 1 : close), true),
      }
    }
  }

  function hide() {
    guide.hidden = true
    view.CSS.highlights?.delete(highlightName)
  }

  function draw() {
    frame = undefined
    const candidate = context()
    if (!candidate) return hide()
    const { focusNode, focusOffset } = candidate.selection
    const caret = focusNode && caretBox(doc, focusNode, focusOffset)
    if (!caret) return hide()
    const x = caret.x + caret.width / 2
    const y = caret.y + caret.height / 2
    if (!article.contains(doc.elementFromPoint(x, y))) return hide()

    const { run, label } = candidate
    closer.textContent = run?.closer ?? ""
    key.textContent = label
    const inline =
      run && !run.node.data.slice(run.end) && !run.node.nextSibling && x < view.innerWidth - 34
    guide.toggleAttribute("data-inline-closer", !!inline)
    guide.style.setProperty("--docs-editor-inline-line", `${caret.height}px`)
    guide.style.left = `${Math.max(4, Math.min(x + 3, view.innerWidth - (label === "Tab" ? 55 : 85)))}px`
    guide.style.top = `${Math.max(4, caret.y - 23)}px`
    guide.hidden = false
    if (run && view.CSS.highlights && typeof Highlight !== "undefined") {
      const range = doc.createRange()
      range.setStart(run.node, run.start)
      range.setEnd(run.node, run.end)
      view.CSS.highlights.set(highlightName, new Highlight(range))
    } else view.CSS.highlights?.delete(highlightName)
  }

  function schedule() {
    if (frame === undefined) frame = view.requestAnimationFrame(draw)
  }

  doc.addEventListener("selectionchange", schedule, { signal })
  article.addEventListener(
    "input",
    () => {
      dismissed = undefined
      schedule()
    },
    { signal },
  )
  for (const type of ["blur", "compositionstart", "compositionend"])
    article.addEventListener(type, schedule, { signal })
  view.addEventListener("scroll", schedule, { capture: true, passive: true, signal })
  view.addEventListener("resize", schedule, { signal })
  article.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return
      if (event.key !== "Tab" && event.key !== "Escape") return
      const candidate = context()
      if (!candidate) return
      if (event.key === "Escape") {
        const { focusNode: node, focusOffset: offset } = candidate.selection
        if (node) dismissed = { node, offset, value: node.nodeValue }
        hide()
        return
      }
      if (event.shiftKey !== (candidate.label === "Shift Tab")) return
      perform(event, candidate.apply)
      schedule()
    },
    { signal },
  )
  signal.addEventListener(
    "abort",
    () => {
      if (frame !== undefined) view.cancelAnimationFrame(frame)
      hide()
      guide.remove()
    },
    { once: true },
  )
}
