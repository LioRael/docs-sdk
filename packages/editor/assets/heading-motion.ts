import { proseBlock } from "./heading-input.ts"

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
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing === "normal" ? "0px" : style.letterSpacing,
    marginTop: style.marginTop,
    marginBottom: style.marginBottom,
    color: style.color,
  }
}

export function mountHeadingMotion(article: HTMLElement, signal: AbortSignal, align: () => void) {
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

  // A native undo or redo also replaces the block. Keep the outgoing
  // computed style, including any in-flight values, before the DOM changes.
  function capture(event: InputEvent) {
    const selection = doc.getSelection()
    if (!selection || event.isComposing || !enabled()) return
    if (
      !/^history(?:Undo|Redo)$/.test(event.inputType) &&
      !(event.inputType === "insertText" && event.data === " " && selection.focusOffset <= 6) &&
      !(
        (event.inputType === "deleteContentBackward" || event.inputType === "insertParagraph") &&
        selection.focusOffset === 0
      )
    )
      return
    const block = proseBlock(selection.focusNode)
    if (!block || !article.contains(block)) return
    const parent = block.parentElement!
    const previous = block.previousElementSibling
    const following = block.nextElementSibling
    const from = typography(block)
    return () => {
      if (block.isConnected || !parent.isConnected) return
      const next = previous ? previous.nextElementSibling : parent.firstElementChild
      if (
        !(next instanceof HTMLElement) ||
        next.nextElementSibling !== following ||
        next.localName === block.localName ||
        !(block.tagName.startsWith("H") || next.tagName.startsWith("H")) ||
        proseBlock(next) !== next
      )
        return
      const animation = next.animate([from, typography(next)], { duration: 270, easing })
      active.add(animation)
      if (!frame) follow()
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
    () => {
      update?.()
      update = undefined
    },
    { signal },
  )
  signal.addEventListener("abort", stop, { once: true })
}
