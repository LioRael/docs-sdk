import { textPairs } from "./paired-input.ts"

// Work only on a requested expansion. Offset arithmetic uses the same UTF-16
// units as a DOM Range and Intl.Segmenter, including across inline marks.
function expand(article: HTMLElement, range: Range) {
  const node = range.startContainer
  const parent = node instanceof Element ? node : node.parentElement
  const block = parent?.closest("[data-docs-editor-block], [data-docs-editor-field]")
  if (
    !block?.matches("p, li, h1, h2, h3, h4, h5, h6") ||
    !article.contains(block) ||
    !block.contains(range.endContainer) ||
    block.querySelector('[contenteditable="false"]:not([data-docs-editor-stop])')
  )
    return

  const doc = article.ownerDocument
  const prefix = doc.createRange()
  prefix.selectNodeContents(block)
  prefix.setEnd(node, range.startOffset)
  const start = prefix.toString().length
  const end = start + range.toString().length
  const text = block.textContent ?? ""
  let from = 0
  let to = text.length
  if (!start && end === to) return

  function consider(at: number, length: number) {
    if (at <= start && at + length >= end && length > end - start && length < to - from) {
      from = at
      to = at + length
    }
  }

  const mark = parent?.closest("a, code, strong, em, b, i, s, del, strike")
  if (mark && block.contains(mark) && mark.contains(range.endContainer)) {
    prefix.setEndBefore(mark)
    consider(prefix.toString().length, mark.textContent?.length ?? 0)
  }

  for (const [open, close] of textPairs(text)) {
    consider(open + 1, close - open - 1)
    consider(open, close - open + 1)
  }

  if (typeof Intl.Segmenter === "function") {
    const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)
    const sentence = sentences.containing(Math.min(start, text.length - 1))
    if (sentence) consider(sentence.index, sentence.segment.trimEnd().length)
    if (range.collapsed) {
      const words = new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)
      const next = words.containing(start)
      const word = next?.isWordLike ? next : words.containing(start - 1)
      if (word?.isWordLike) consider(word.index, word.segment.length)
    }
  }

  const result = doc.createRange()
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let offset = 0
  for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
    const limit = offset + (leaf.textContent?.length ?? 0)
    if (offset <= from && from < limit) result.setStart(leaf, from - offset)
    if (to <= limit) {
      result.setEnd(leaf, to - offset)
      return result
    }
    offset = limit
  }
}

/** Preserve the original focus end and let the browser own copy, edits and undo. */
export function mountSelectionScopes(article: HTMLElement, signal: AbortSignal) {
  const doc = article.ownerDocument
  const history: Range[] = []
  let current: Range | undefined

  function reset() {
    history.length = 0
    current = undefined
  }

  article.addEventListener("input", reset, { signal })
  article.addEventListener("pointerdown", reset, { signal })
  article.addEventListener("blur", reset, { signal })
  article.addEventListener(
    "keydown",
    (event) => {
      if (
        !event.altKey ||
        !event.shiftKey ||
        event.ctrlKey === event.metaKey ||
        (event.key !== "ArrowRight" && event.key !== "ArrowLeft") ||
        event.isComposing ||
        event.defaultPrevented
      )
        return
      const selection = doc.getSelection()
      if (!selection || selection.rangeCount !== 1 || doc.activeElement !== article) return
      const range = selection.getRangeAt(0)
      if (
        current &&
        (current.compareBoundaryPoints(Range.START_TO_START, range) ||
          current.compareBoundaryPoints(Range.END_TO_END, range))
      )
        reset()
      event.preventDefault()
      if (event.repeat) return
      const grow = event.key === "ArrowRight"
      const next = grow ? expand(article, range) : history.pop()
      if (!next) return
      if (grow) history.push(range.cloneRange())
      const backwards =
        !range.collapsed &&
        selection.anchorNode === range.endContainer &&
        selection.anchorOffset === range.endOffset
      const { startContainer, startOffset, endContainer, endOffset } = next
      if (backwards)
        selection.setBaseAndExtent(endContainer, endOffset, startContainer, startOffset)
      else selection.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset)
      current = next
    },
    { signal },
  )
}
