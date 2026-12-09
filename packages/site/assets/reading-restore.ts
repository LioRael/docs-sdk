import { readReadingPosition, readingBlocks, type SavedReading } from "./reading-position.ts"

declare global {
  interface Window {
    __docsRestoreReading?: (
      paper: HTMLElement,
      position: SavedReading,
      anchor: HTMLElement | null,
      waitForEnhancement: boolean,
    ) => void
  }
}

export function restoreReadingPosition(
  paper: HTMLElement,
  position: SavedReading | undefined,
  anchor: HTMLElement | null = null,
  blocks = readingBlocks,
  waitForEnhancement = false,
) {
  const fragmentTarget = anchor && anchor !== paper && paper.contains(anchor) ? anchor : null
  if (position) {
    const [left, top] = position.position
    paper.scrollTo({ left, top, behavior: "instant" })
  } else fragmentTarget?.scrollIntoView({ behavior: "instant" })
  let marker = position?.marker
  const matches = (block: Element) =>
    block.tagName === marker?.tag &&
    block.textContent.trim().slice(0, 80) === marker.text &&
    block.getClientRects().length > 0
  function findReadingBlock() {
    if (!marker) return
    const byId = marker.id ? document.getElementById(marker.id) : null
    if (byId && paper.contains(byId) && matches(byId)) return byId
    let readingBlock: Element | undefined
    let nearest = Infinity
    for (const [index, block] of blocks(paper).entries()) {
      const distance = Math.abs(index - marker.index)
      if (distance >= nearest || !matches(block)) continue
      readingBlock = block
      nearest = distance
    }
    return readingBlock
  }
  let readingBlock = findReadingBlock()
  if (marker || fragmentTarget) {
    const guard = new AbortController()
    let readingTop = paper.scrollTop
    const release = () => guard.abort()
    // WebKit keeps the pending anchor on the frame, even when the article is the scrollport.
    // A clamped frame scroll drops that anchor without moving the viewport.
    const clearFrameAnchor = () => {
      if (!scrollY) window.scrollTo(scrollX, -1)
    }
    paper.setAttribute("data-docs-restoring-reading", "")
    guard.signal.addEventListener(
      "abort",
      () => paper.removeAttribute("data-docs-restoring-reading"),
      { once: true },
    )
    const align = () => {
      const top = paper.scrollTop
      if (fragmentTarget && Math.abs(readingTop - top) > 2) {
        const inset =
          Number.parseFloat(getComputedStyle(fragmentTarget).scrollMarginBlockStart) || 0
        const offset =
          fragmentTarget.getBoundingClientRect().top - paper.getBoundingClientRect().top
        const fragmentTop = Math.max(
          0,
          Math.min(paper.scrollHeight - paper.clientHeight, top + offset - paper.clientTop - inset),
        )
        if (Math.abs(fragmentTop - top) <= 1) {
          clearFrameAnchor()
          paper.scrollTo({ top: readingTop, behavior: "instant" })
          return
        }
      }
      if (!readingBlock || !paper.contains(readingBlock)) readingBlock = findReadingBlock()
      if (readingBlock && marker) {
        const offset = readingBlock.getBoundingClientRect().top - paper.getBoundingClientRect().top
        const delta = offset - marker.offset
        if (Math.abs(delta) > 0.75) paper.scrollBy({ top: delta, behavior: "instant" })
      }
      readingTop = paper.scrollTop
    }
    align()
    // Input ends marker alignment. Native fragment scrolling can still arrive after that input.
    const options = { capture: true, passive: true, signal: guard.signal }
    for (const event of ["wheel", "pointerdown", "touchstart", "touchmove", "keydown"])
      window.addEventListener(
        event,
        () => {
          marker = undefined
          if (fragmentTarget) {
            clearFrameAnchor()
            // Async input can move the pane before its scroll event reaches the main thread.
            align()
          } else release()
        },
        options,
      )
    for (const event of ["popstate", "hashchange", "pagehide"])
      window.addEventListener(event, release, options)
    window.addEventListener(
      "click",
      (event) => {
        if (event.target instanceof Element && event.target.closest("a[href]")) release()
      },
      options,
    )
    let settling = false
    const settle = () => {
      if (settling || guard.signal.aborted) return
      settling = true
      void Promise.resolve(document.fonts?.ready).then(() => {
        if (guard.signal.aborted) return
        // WebKit may reapply the original fragment after its pending layout work.
        const timer = window.setTimeout(
          () => {
            align()
            release()
          },
          fragmentTarget ? 180 : 0,
        )
        guard.signal.addEventListener("abort", () => clearTimeout(timer), { once: true })
      })
    }
    let loaded = document.readyState === "complete"
    let enhanced = !waitForEnhancement
    const finish = () => {
      if (fragmentTarget) clearFrameAnchor()
      align()
      if (loaded && enhanced) settle()
    }
    if (!loaded)
      window.addEventListener(
        "load",
        () => {
          loaded = true
          finish()
        },
        { once: true, signal: guard.signal },
      )
    if (waitForEnhancement) {
      // A lazy preview can change the height of content above the saved reading block.
      window.addEventListener(
        "docs:reading-ready",
        () => {
          enhanced = true
          finish()
        },
        { once: true, signal: guard.signal },
      )
      const timeout = window.setTimeout(settle, 5000)
      guard.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true })
    }
    finish()
    paper.addEventListener("scroll", align, { passive: true, signal: guard.signal })
    if (marker) {
      const observer = new ResizeObserver(align)
      for (const section of paper.children) observer.observe(section)
      guard.signal.addEventListener("abort", () => observer.disconnect(), { once: true })
    }
  }
}

function prepareReadingPosition() {
  const id = (history.state as Record<string, unknown> | null)?.docsSdkEntry
  if (typeof id === "string" || (location.hash.length > 1 && !location.hash.includes(":~:")))
    document.documentElement.setAttribute("data-docs-reading-pending", "")
}

function placeReadingPosition(
  read: typeof readReadingPosition,
  restore: typeof restoreReadingPosition,
  blocks: typeof readingBlocks,
) {
  window.__docsRestoreReading = (paper, position, anchor, wait) =>
    restore(paper, position, anchor, blocks, wait)
  try {
    const paper = document.querySelector<HTMLElement>("[data-docs-layout] > main")
    if (!paper) return
    const id = (history.state as Record<string, unknown> | null)?.docsSdkEntry
    const saved = typeof id === "string" ? read(id, location.href) : undefined
    let anchor: HTMLElement | null = null
    try {
      anchor = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    } catch {}
    history.scrollRestoration = "manual"
    if (saved || anchor) restore(paper, saved, anchor, blocks, true)
  } finally {
    document.documentElement.removeAttribute("data-docs-reading-pending")
  }
}

// Keep the synchronous reading bootstrap small while retaining comments in its source.
function inlineReadingSource(source: { toString(): string }): string {
  return source
    .toString()
    .replace(/^[ \t]*\/\/[^\n]*\n/gm, "")
    .replace(/^[ \t]+/gm, "")
}

export const prepareReadingScript = `(${inlineReadingSource(prepareReadingPosition)})()`
export const placeReadingScript = `(${inlineReadingSource(placeReadingPosition)})(${[
  readReadingPosition,
  restoreReadingPosition,
  readingBlocks,
]
  .map(inlineReadingSource)
  .join(",")})`
