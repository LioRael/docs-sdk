import { moveSiteReading, siteReadingPane, siteReadingPosition } from "./site-reading.ts"

const readingBlocks = "h1,h2,h3,h4,h5,h6,p,li,pre,figcaption,td"
const blockKey = (block: Element) => block.textContent?.trim().slice(0, 80)

type ReadingPosition = {
  id: string
  index: number
  tag: string
  key: string
  offset: number
  inset: number
}

function readingTop(pane: HTMLElement | undefined) {
  if (pane) return Math.max(0, pane.getBoundingClientRect().top)
  const header = document.querySelector("body > header.bar")
  const box = header?.getBoundingClientRect()
  return box && box.top <= 1 ? Math.max(0, box.bottom) : 0
}

function textPositions(block: Element) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  const runs: { node: Node; end: number }[] = []
  let length = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const size = node.textContent?.length ?? 0
    if (size) runs.push({ node, end: (length += size) })
  }
  const range = document.createRange()
  return {
    length,
    top(offset: number) {
      const run = runs.find(({ end }) => offset < end)
      if (!run) return block.getBoundingClientRect().top
      const start = offset - run.end + run.node.textContent!.length
      range.setStart(run.node, start)
      range.setEnd(run.node, start + 1)
      return range.getBoundingClientRect().top
    },
  }
}

function captureReadingPosition(): ReadingPosition | undefined {
  const scroll = siteReadingPosition()
  const pane = siteReadingPane()
  if (scroll[1] < 2) return
  const main = document.querySelector("main")
  const blocks = Array.from(main?.querySelectorAll(readingBlocks) ?? [])
  const top = readingTop(pane)
  const line = top + 24

  for (const [index, block] of blocks.entries()) {
    const box = block.getBoundingClientRect()
    const key = blockKey(block)
    if (!key || !box.height || box.bottom <= line) continue
    if (box.top > line + 80) return
    const text = textPositions(block)
    let start = 0
    let end = Math.max(0, text.length - 1)
    // Find the logical character on the visible line, even when the paragraph wraps
    // differently in the other theme. A pixel offset alone cannot do that.
    while (start < end) {
      const middle = Math.floor((start + end) / 2)
      if (text.top(middle) < line && box.top < line) start = middle + 1
      else end = middle
    }
    return {
      id: block.id,
      index,
      tag: block.tagName,
      key,
      offset: start,
      inset: Math.max(0, text.top(start) - top),
    }
  }
}

export function capturePreviewReading() {
  return { scroll: siteReadingPosition(), reading: captureReadingPosition() }
}

export function restorePreviewReading({
  scroll,
  reading,
}: ReturnType<typeof capturePreviewReading>) {
  const pane = siteReadingPane()
  if (pane) window.scrollTo({ left: 0, top: 0, behavior: "instant" })
  moveSiteReading(scroll)
  if (!reading) return
  const main = document.querySelector("main")
  const blocks = Array.from(main?.querySelectorAll(readingBlocks) ?? [])
  const exact = reading.id ? document.getElementById(reading.id) : blocks[reading.index]
  const matches = (block: Element) =>
    block.tagName === reading.tag && blockKey(block) === reading.key
  const block = exact && main?.contains(exact) && matches(exact) ? exact : blocks.find(matches)
  if (!block) return
  const text = textPositions(block)
  const delta =
    text.top(Math.min(reading.offset, Math.max(0, text.length - 1))) -
    readingTop(pane) -
    reading.inset
  const scroller = pane ?? window
  scroller.scrollBy({ top: delta, behavior: "instant" })
}

let activePreview: ViewTransition | undefined
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")

export type PreviewEffect = "fade" | "blur"

export function canSnapshotPreview() {
  return (
    !reducedMotion.matches &&
    typeof document.startViewTransition === "function" &&
    document.visibilityState === "visible"
  )
}

export async function presentPreview(effect: PreviewEffect, update: () => void | Promise<void>) {
  activePreview?.skipTransition()
  if (!canSnapshotPreview()) return update()

  const root = document.documentElement
  root.setAttribute("data-docs-preview-transition", effect)
  const transition = document.startViewTransition(update)
  activePreview = transition
  const motion = () => {
    if (reducedMotion.matches) transition.skipTransition()
  }
  reducedMotion.addEventListener("change", motion)
  void transition.ready.catch(() => {})
  const finish = () => {
    reducedMotion.removeEventListener("change", motion)
    if (activePreview !== transition) return
    activePreview = undefined
    root.removeAttribute("data-docs-preview-transition")
    dispatchEvent(new Event("docs:preview-settled"))
  }
  void transition.finished.then(finish, finish)
  await transition.updateCallbackDone
}
