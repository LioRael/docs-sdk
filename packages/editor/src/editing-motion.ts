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
    "--docs-editor-margin-start": style.marginBlockStart,
    "--docs-editor-margin-end": style.marginBlockEnd,
    color: style.color,
  }
}

// Track the derivative of each live type metric. A reversal starts at the
// rendered size and keeps its incoming velocity, including a second reversal.
const metrics = [
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "paddingInlineStart",
  "--docs-editor-margin-start",
  "--docs-editor-margin-end",
] as const
type Velocity = Partial<Record<(typeof metrics)[number], number>>
const typeMotion = "data-docs-editor-type-motion"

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
  const active = new Map<HTMLElement, Animation>()
  const slopes = new WeakMap<Animation, () => Velocity>()
  let frame = 0

  function cancel(node: HTMLElement, animation: Animation) {
    node.removeAttribute(typeMotion)
    animation.cancel()
  }

  function stop() {
    win.cancelAnimationFrame(frame)
    for (const [node, animation] of active) cancel(node, animation)
    active.clear()
    frame = 0
  }

  function follow() {
    frame = 0
    if (!enabled()) stop()
    for (const [node, animation] of active) {
      if (
        animation.playState === "finished" ||
        animation.playState === "idle" ||
        !node.isConnected
      ) {
        cancel(node, animation)
        active.delete(node)
      }
    }
    align()
    if (active.size) frame = win.requestAnimationFrame(follow)
  }

  function start(node: HTMLElement, frames: Keyframe[], duration: number, resize = false) {
    const previous = active.get(node)
    if (previous) cancel(node, previous)
    const animation = node.animate(frames, {
      duration,
      easing: resize ? "linear" : easing,
      fill: resize ? "both" : "none",
    })
    if (resize) node.setAttribute(typeMotion, "")
    active.set(node, animation)
    if (!frame) follow()
    return animation
  }

  function resizeType(node: HTMLElement, from: ReturnType<typeof typography>, speed: Velocity) {
    const to = typography(node)
    const duration = 270
    const rate = (2 * Math.PI) / 180
    const tracks = metrics.flatMap((key) => {
      const value = parseFloat(to[key])
      const gap = parseFloat(from[key]) - value
      if (!Number.isFinite(gap)) return []
      return [{ key, value, gap, velocity: speed[key] ?? 0 }]
    })
    const frames = Array.from({ length: 31 }, (_, i) => {
      const offset = i / 30
      if (!i) return { offset, ...from }
      if (i === 30) return { offset, ...to }
      const time = offset * duration
      const decay = Math.exp(-rate * time)
      const keyframe: Keyframe = { offset }
      for (const { key, value, gap, velocity } of tracks) {
        const at = value + (gap + (velocity + rate * gap) * time) * decay
        keyframe[key] = key === "fontWeight" ? String(Math.max(1, Math.min(at, 1000))) : at + "px"
      }
      return keyframe
    })
    const motion = start(node, frames, duration, true)
    slopes.set(motion, () => {
      const time = Number(motion.currentTime)
      const velocity: Velocity = {}
      for (const track of tracks) {
        const drift = (track.velocity + rate * track.gap) * time
        velocity[track.key] = (track.velocity - rate * drift) * Math.exp(-rate * time)
      }
      return velocity
    })
  }

  function play(node: HTMLElement, from: Keyframe, duration: number) {
    // An implicit unitless line-height flips halfway through a transition
    // from pixels. Interpolate two resolved lengths, then release to CSS.
    const to =
      from.lineHeight === undefined ? {} : { lineHeight: getComputedStyle(node).lineHeight }
    start(node, [from, to], duration)
  }

  // Watch only new runs. Native bold/italic commands and history can bypass
  // beforeinput, and ordinary character edits never need a paragraph scan.
  const marks = new MutationObserver((records) => {
    if (!enabled()) return
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (
          !(node instanceof HTMLElement) ||
          !node.matches("strong, b, em, i, del, s, strike, code")
        )
          continue
        const paragraph = node.closest(".prose > :is(p, blockquote)[data-docs-editor-block]")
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

  function captureRemoval(first: HTMLElement, last: HTMLElement) {
    const after = last.nextElementSibling
    const parent = first.parentElement
    if (!after || !parent || last.parentElement !== parent) return
    const offset = () => after.getBoundingClientRect().top - parent.getBoundingClientRect().top
    const top = offset()
    return () => {
      const merged = after.previousElementSibling
      if (
        !after.isConnected ||
        after.parentElement !== parent ||
        !parent.isConnected ||
        (first.isConnected && last.isConnected) ||
        !(merged instanceof HTMLElement) ||
        !merged.matches("p, h2, h3, h4, h5, h6, blockquote")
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

  function captureParagraph(block: HTMLElement, action: string) {
    if (action === "insertParagraph") {
      // Enter on an empty heading converts it back to prose. Let the
      // typography transition handle that replacement, not a split.
      if (block.matches("p") && /^(?:---|___|\*\*\*|\x60{3}.*|~{3}.*)$/.test(block.textContent))
        return
      if (!block.matches("p, blockquote") && (!block.tagName.startsWith("H") || !block.textContent))
        return
      const parent = block.parentElement!
      const before = block.previousElementSibling
      const after = block.nextElementSibling
      return () => {
        const first = before ? before.nextElementSibling : parent.firstElementChild
        const second = first?.nextElementSibling
        if (
          !first?.matches("p, h2, h3, h4, h5, h6, blockquote") ||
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
    if (
      first instanceof HTMLElement &&
      first.matches("p") &&
      second instanceof HTMLElement &&
      second.matches("p")
    )
      return captureRemoval(first, second)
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
    if (
      !selection.isCollapsed &&
      selection.rangeCount &&
      (action.startsWith("delete") || action.startsWith("insert"))
    ) {
      const range = selection.getRangeAt(0)
      const first = proseBlock(range.startContainer)
      const last = proseBlock(range.endContainer)
      if (first && last && first !== last && article.contains(first))
        return captureRemoval(first, last)
    }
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
    if (!history && !space && !back && !enter) return resize
    const parent = block.parentElement!
    const previous = block.previousElementSibling
    const following = block.nextElementSibling
    const prior = active.get(block)
    const speed = prior && slopes.get(prior)?.()
    const from = typography(block)
    return () => {
      if (!parent.isConnected) return
      const next = previous ? previous.nextElementSibling : parent.firstElementChild
      if (next === block) return resize?.()
      if (!(next instanceof HTMLElement)) return
      const after = next.nextElementSibling
      const emptyBreak =
        after?.matches("p") &&
        after.getAttribute("data-docs-editor-block") ===
          block.getAttribute("data-docs-editor-block") &&
        (!after.firstChild || after.matches(":has(> br:only-child)")) &&
        !after.textContent &&
        next.contains(selection.focusNode)
      if (
        (block.isConnected && !(emptyBreak && after === block)) ||
        (after !== following &&
          !((emptyBreak || next.matches("hr")) && after?.nextElementSibling === following)) ||
        next.localName === block.localName ||
        (!next.matches("hr[data-docs-editor-rule]") && proseBlock(next) !== next)
      )
        return
      if (block.tagName.startsWith("H") || next.tagName.startsWith("H"))
        resizeType(next, from, speed ?? {})
      else if (next.matches("hr")) play(next, { opacity: 0, scale: "0.85 1" }, 210)
      else if (
        block.hasAttribute(listAttribute) ||
        next.hasAttribute(listAttribute) ||
        next.matches("blockquote, pre") ||
        block.matches("blockquote, pre")
      )
        play(next, { paddingInlineStart: from.paddingInlineStart, opacity: 0.65 }, 210)
    }
  }

  let update: (() => void) | undefined
  let previousBeforeInput: InputEvent | undefined
  article.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Tab" || event.isComposing || !enabled()) return
      const selection = doc.getSelection()
      const item = () => {
        const node = selection?.focusNode
        return (node instanceof Element ? node : node?.parentElement)?.closest("li")
      }
      const prior = item()
      if (!prior || !selection?.isCollapsed || !article.contains(prior)) return
      const left = prior.getBoundingClientRect().left
      update = () => {
        const next = item()
        if (!next) return
        const delta = left - next.getBoundingClientRect().left
        if (delta)
          play(
            next,
            { marginLeft: parseFloat(getComputedStyle(next).marginLeft) + delta + "px" },
            180,
          )
      }
    },
    { capture: true, signal },
  )
  article.addEventListener(
    "beforeinput",
    (event) => {
      // WebKit dispatches another beforeinput inside the native edit command.
      // Keep the geometry captured while the outer event is still dispatching.
      if (previousBeforeInput && previousBeforeInput.eventPhase !== Event.NONE) return
      previousBeforeInput = event
      update = capture(event)
    },
    { capture: true, signal },
  )
  function complete() {
    const finish = update
    update = undefined
    finish?.()
  }
  article.addEventListener(
    "beforeinput",
    (event) => {
      // WebKit can dispatch input later for formatBlock. The outer event's
      // handler already completed the native command before bubbling here.
      if (event === previousBeforeInput && event.defaultPrevented) complete()
    },
    { signal },
  )
  article.addEventListener(
    "input",
    (event) => {
      // Undo can reuse the surviving paragraph of a merge. Its old margin
      // would keep moving the restored text under a new pointer selection.
      // Capture above already sampled any heading transition to reverse.
      if (event.inputType === "historyUndo" || event.inputType === "historyRedo") stop()
      complete()
    },
    { signal },
  )
  signal.addEventListener("abort", stop, { once: true })
}
