import type { AutopilotLocation, AutopilotReference } from "@docs-sdk-dev/node/internal/authoring"

const highlight = "docs-studio-reference"

// Match across syntax-highlighting spans without inserting markup into a
// contenteditable, moving its caret or opening the formatting toolbar.
function rangeIn(block: HTMLElement, value: string, occurrence: number) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  const nodes: { node: Node; start: number; end: number }[] = []
  let content = ""
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('button, [aria-hidden="true"]')) continue
    const start = content.length
    content += node.textContent
    nodes.push({ node, start, end: content.length })
  }
  let index = -value.length
  for (let i = 0; i <= occurrence; i++) {
    index = content.indexOf(value, index + value.length)
    if (index < 0) return
  }
  const end = index + value.length
  const from = nodes.find((n) => index < n.end)
  const to = nodes.find((n) => end <= n.end)
  if (!from || !to) return
  const range = document.createRange()
  range.setStart(from.node, index - from.start)
  range.setEnd(to.node, end - to.start)
  return range
}

export function locate(reference: AutopilotReference, hit: AutopilotLocation) {
  const main = document.getElementById("main")
  if (!main) return
  const block = main.querySelector<HTMLElement>(
    `[data-docs-editor-source="${reference.revision}:${hit.blockLine}"]`,
  )
  if (block) {
    const range = rangeIn(block, hit.value, hit.occurrence)
    if (range) return { block, range }
  }
  // Some renderers have no source stamps. A unique, exact visible match is
  // useful for navigation, but never an edit target.
  if (
    main.querySelector("[data-docs-editor-source]") &&
    !main.querySelector(`[data-docs-editor-source^="${reference.revision}:"]`)
  )
    return
  const selector =
    hit.kind === "example"
      ? "pre"
      : hit.kind === "api"
        ? "a, [data-docs-reference], pre"
        : "p, h1, h2, h3, h4, h5, h6, li, td, th"
  const candidates = [...main.querySelectorAll<HTMLElement>(selector)].filter(
    (element) => element.getClientRects().length && element.textContent?.includes(hit.value),
  )
  const target = candidates.length === 1 && candidates[0]
  if (!target) return
  const range = rangeIn(target, hit.value, hit.occurrence)
  if (range) return { block: target, range }
}

type Target = NonNullable<ReturnType<typeof locate>>

// An author can move from the rail to an exact reference in the page and
// back without replacing native selections, links or the editing caret.
export function markRelated(
  reference: AutopilotReference,
  selected: AutopilotLocation,
  select: (index: number) => void,
) {
  const main = document.getElementById("main")
  if (
    !main ||
    typeof Highlight === "undefined" ||
    !CSS.highlights ||
    reference.locations.length < 2
  )
    return
  const related = "docs-studio-related"
  const ranges = new Map<Range, number>()
  for (const [index, hit] of reference.locations.entries()) {
    if (hit === selected) continue
    const target = locate(reference, hit)
    if (target && !target.range.startContainer.parentElement?.closest("a,button"))
      ranges.set(target.range, index)
  }
  if (!ranges.size) return
  const marks = new Highlight()
  for (const range of ranges.keys()) marks.add(range)
  CSS.highlights.set(related, marks)
  function click(event: MouseEvent) {
    if (
      event.defaultPrevented ||
      event.button ||
      event.detail !== 1 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      !getSelection()?.isCollapsed ||
      !(event.target instanceof Element) ||
      event.target.closest("a,button,input,textarea,select")
    )
      return
    for (const [range, index] of ranges) {
      if (!range.intersectsNode(event.target)) continue
      for (const rect of range.getClientRects()) {
        if (
          rect.left <= event.clientX &&
          event.clientX <= rect.right &&
          rect.top <= event.clientY &&
          event.clientY <= rect.bottom
        )
          return select(index)
      }
    }
  }
  main.addEventListener("click", click)
  return () => {
    main.removeEventListener("click", click)
    CSS.highlights.delete(related)
  }
}

export function mark({ range, block }: Target, supplement?: string) {
  const supported = typeof Highlight !== "undefined" && CSS.highlights
  if (supported) CSS.highlights.set(highlight, new Highlight(range))
  else block.dataset.docsReviewTarget = ""
  if (supplement) block.dataset.docsReviewAddition = supplement
  return () => {
    if (supported) CSS.highlights.delete(highlight)
    delete block.dataset.docsReviewTarget
    delete block.dataset.docsReviewAddition
  }
}

export function revealReference({ block, range }: Target, panel: HTMLElement) {
  const motion =
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !document.documentElement.hasAttribute("data-docs-motion-reduced")
  const behavior = motion ? "smooth" : "instant"
  const area = range.getBoundingClientRect()
  if (block.scrollWidth > block.clientWidth) {
    const bounds = block.getBoundingClientRect()
    if (area.left < bounds.left + 16 || area.right > bounds.right - 16)
      block.scrollBy({ left: area.left - bounds.left - 32, behavior })
  }
  const article = document.getElementById("main")!
  const scroller = /auto|scroll/.test(getComputedStyle(article).overflowY) ? article : window
  const bounds = article.getBoundingClientRect()
  let top = Math.max(0, bounds.top)
  let bottom = Math.min(window.innerHeight, bounds.bottom)
  if (panel.hasAttribute("data-compact")) {
    const box = panel.getBoundingClientRect()
    if (box.left < bounds.right && box.right > bounds.left) bottom = Math.min(bottom, box.top)
    const dock = document.querySelector(".docs-dev-dock")?.getBoundingClientRect()
    if (dock && dock.right > bounds.left && dock.left < bounds.right) {
      if (dock.top > window.innerHeight / 2) bottom = Math.min(bottom, dock.top)
      else top = Math.max(top, dock.bottom)
    }
  }
  const center = top + Math.max(40, (bottom - top) * 0.44)
  const offset = area.top + area.height / 2 - center
  // When a long paragraph wraps on a phone, keep the proposed sentence in view.
  const addition = block.hasAttribute("data-docs-review-addition")
  scroller.scrollBy({
    top: addition ? Math.max(offset, block.getBoundingClientRect().bottom - bottom + 12) : offset,
    behavior,
  })
}
