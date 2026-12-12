import { listAttribute, proseBlock } from "./markdown-input.ts"

// Sample a critically damped spring with a 180 ms period. Animate real type
// metrics so wrapping, the gap above the line and the next paragraph move together.
const easing =
  "linear(" +
  Array.from({ length: 31 }, (_, i) => {
    const t = (2 * Math.PI * 1.5 * i) / 30
    return i === 30 ? 1 : (1 - (1 + t) * Math.exp(-t)).toFixed(5)
  }).join(",") +
  ")"

function typography(block: HTMLElement) {
  const style = getComputedStyle(block)
  return {
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing === "normal" ? "0px" : style.letterSpacing,
    paddingInlineStart: style.paddingInlineStart,
    marginTop: style.marginTop,
    marginBottom: style.marginBottom,
    color: style.color,
  }
}

export function mountEditingMotion(article: HTMLElement, signal: AbortSignal, align: () => void) {
  const doc = article.ownerDocument
  const win = doc.defaultView!
  if (!article.animate || !win.CSS.supports("animation-timing-function", easing)) return
  const motion = win.matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)")
  const root = doc.documentElement
  const enabled = () =>
    motion.matches &&
    !root.hasAttribute("data-docs-motion-reduced") &&
    root.dataset.docsPreset !== "uisdk"
  const active = new Set<Animation>()
  let frame = 0

  function stop() {
    win.cancelAnimationFrame(frame)
    for (const animation of active) animation.cancel()
    active.clear()
    frame = 0
  }

  function follow() {
    frame = 0
    if (!enabled()) stop()
    for (const animation of active) {
      if (
        animation.playState === "finished" ||
        animation.playState === "idle" ||
        !(animation.effect as KeyframeEffect).target?.isConnected
      ) {
        animation.cancel()
        active.delete(animation)
      }
    }
    align()
    if (active.size) frame = win.requestAnimationFrame(follow)
  }

  function play(node: HTMLElement, from: Keyframe, duration: number) {
    // An implicit unitless line-height flips halfway through a transition
    // from pixels. Interpolate two resolved lengths, then release to CSS.
    const to =
      from.lineHeight === undefined ? {} : { lineHeight: getComputedStyle(node).lineHeight }
    active.add(node.animate([from, to], { duration, easing }))
    if (!frame) follow()
  }

  // Watch only new runs. Native bold/italic commands and history can bypass
  // beforeinput, and ordinary character edits never need a paragraph scan.
  const marks = new MutationObserver((records) => {
    if (!enabled()) return
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement) || !node.matches("strong, b, em, i, code")) continue
        const paragraph = node.closest(".prose > p[data-docs-editor-block]")
        if (!paragraph || !article.contains(paragraph)) continue
        // Native toggle commands read the computed font weight. Animate paint
        // without changing the answer to a second command during the transition.
        const from: Keyframe = { color: getComputedStyle(paragraph).color, opacity: 0.65 }
        if (node.matches("code")) {
          from.paddingInlineStart = "0px"
          from.paddingInlineEnd = "0px"
          from.backgroundColor = "transparent"
        }
        play(node, from, 150)
      }
    }
  })
  marks.observe(article, { childList: true, subtree: true })
  signal.addEventListener("abort", () => marks.disconnect(), { once: true })

  function captureList(list: HTMLElement, selection: Selection) {
    const count = list.childElementCount
    const after = list.nextElementSibling
    const height = list.getBoundingClientRect().height
    const last = list.lastElementChild
    const inset = last ? parseFloat(getComputedStyle(last).paddingInlineStart) : 0
    const indent = parseFloat(getComputedStyle(list).paddingInlineStart) + inset
    return () => {
      if (!list.isConnected || count === list.childElementCount) return
      const next = list.nextElementSibling
      if (next !== after) {
        if (
          next instanceof HTMLElement &&
          next.matches("p, div") &&
          next.contains(selection.focusNode)
        )
          play(next, { paddingInlineStart: indent + "px" }, 210)
        return
      }
      const focus = selection.focusNode
      const element = focus instanceof Element ? focus : focus?.parentElement
      const item = element?.closest("li") ?? list.lastElementChild
      if (!(item instanceof HTMLElement) || item.parentElement !== list) return
      // Keep the new line at its native insertion point. Animate the space
      // it takes up so every following item and paragraph moves with it.
      const delta = height - list.getBoundingClientRect().height
      if (!delta) return
      const margin = parseFloat(getComputedStyle(item).marginBottom)
      const from: Keyframe = { marginBottom: margin + delta + "px" }
      if (delta < 0) from.opacity = 0
      play(item, from, 210)
    }
  }

  function captureParagraph(block: HTMLElement, action: string) {
    if (action === "insertParagraph") {
      // Enter on an empty heading converts it back to prose. Let the
      // typography transition handle that replacement, not a split.
      if (!block.matches("p") && (!block.tagName.startsWith("H") || !block.textContent)) return
      const parent = block.parentElement!
      const before = block.previousElementSibling
      const after = block.nextElementSibling
      return () => {
        const first = before ? before.nextElementSibling : parent.firstElementChild
        const second = first?.nextElementSibling
        if (
          !first?.matches("p, h2, h3, h4, h5, h6") ||
          !(second instanceof HTMLElement) ||
          !second.matches("p, h2, h3, h4, h5, h6") ||
          second.nextElementSibling !== after
        )
          return
        // Open the gap between lines. The next keystroke can arrive
        // immediately, so leave room for ink even on the very first frame.
        const gap = parseFloat(getComputedStyle(first).marginBottom)
        const from: Keyframe = { marginTop: -gap + "px" }
        if (!second.textContent) {
          const style = getComputedStyle(second)
          const line = parseFloat(style.lineHeight)
          const ink = parseFloat(style.fontSize) * 1.2
          if (ink < line) from.lineHeight = ink + "px"
        }
        play(second, from, 210)
      }
    }
    if (!block.matches("p")) return
    const forward = action === "deleteContentForward"
    if (!forward && action !== "deleteContentBackward") return
    const first = forward ? block : block.previousElementSibling
    const second = first?.nextElementSibling
    const after = second?.nextElementSibling
    if (!(first instanceof HTMLElement) || !first.matches("p") || !second?.matches("p") || !after)
      return
    const parent = block.parentElement!
    const offset = () => after.getBoundingClientRect().top - parent.getBoundingClientRect().top
    const top = offset()
    return () => {
      const merged = after.previousElementSibling
      if (
        !after.isConnected ||
        (merged !== first && merged !== second) ||
        (first.isConnected && second.isConnected) ||
        !(merged instanceof HTMLElement)
      )
        return
      const delta = top - offset()
      if (delta <= 0) return
      const gap = Math.max(
        parseFloat(getComputedStyle(merged).marginBottom),
        parseFloat(getComputedStyle(after).marginTop),
      )
      play(merged, { marginBottom: gap + delta + "px" }, 210)
    }
  }

  // Capture actual in-flight metrics before a native edit replaces the block.
  function capture(event: InputEvent) {
    const selection = doc.getSelection()
    if (!selection || event.isComposing || !enabled()) return
    const action = event.inputType
    const space = action === "insertText" && event.data === " " && selection.focusOffset <= 10
    const history = action === "historyUndo" || action === "historyRedo"
    const back = action === "deleteContentBackward" && selection.focusOffset === 0
    const enter = action === "insertParagraph"
    const focus = selection.focusNode
    const forward =
      action === "deleteContentForward" &&
      focus instanceof Text &&
      selection.focusOffset === focus.length
    if (!history && !space && !back && !enter && !forward) return
    const element = focus instanceof Element ? focus : focus?.parentElement
    const list = !space && element?.closest<HTMLElement>(".prose > :is(ul, ol)")
    const resize = list && article.contains(list) ? captureList(list, selection) : undefined
    if (list && !list.hasAttribute(listAttribute)) return resize
    const block = proseBlock(focus)
    if (!block || !article.contains(block)) return resize
    const flow =
      selection.isCollapsed && (enter || back || forward) && captureParagraph(block, action)
    if (flow) return flow
    if (!history && !space && !back && !(enter && selection.focusOffset === 0)) return resize
    const parent = block.parentElement!
    const previous = block.previousElementSibling
    const following = block.nextElementSibling
    const from = typography(block)
    return () => {
      if (block.isConnected) return resize?.()
      if (!parent.isConnected) return
      const next = previous ? previous.nextElementSibling : parent.firstElementChild
      if (
        !(next instanceof HTMLElement) ||
        next.nextElementSibling !== following ||
        next.localName === block.localName ||
        proseBlock(next) !== next
      )
        return
      if (block.tagName.startsWith("H") || next.tagName.startsWith("H")) play(next, from, 270)
      else if (block.hasAttribute(listAttribute) || next.hasAttribute(listAttribute))
        play(next, { paddingInlineStart: from.paddingInlineStart, opacity: 0.65 }, 210)
    }
  }

  let update: (() => void) | undefined
  article.addEventListener(
    "beforeinput",
    (event) => {
      update = capture(event)
    },
    { capture: true, signal },
  )
  article.addEventListener(
    "input",
    (event) => {
      // Undo can reuse the surviving paragraph of a merge. Its old margin
      // would keep moving the restored text under a new pointer selection.
      // Capture above already sampled any heading transition to reverse.
      if (event.inputType === "historyUndo" || event.inputType === "historyRedo") stop()
      update?.()
      update = undefined
    },
    { signal },
  )
  signal.addEventListener("abort", stop, { once: true })
}
