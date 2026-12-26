import { onCleanup } from "solid-js"

// The first reveal can run before ResizeObserver reports the mounted tray.
// Reserve its actual height before scrollBy clamps to the end of the article.
function reserveTray(
  article: HTMLElement,
  panel: HTMLElement,
  bounds = article.getBoundingClientRect(),
) {
  const box = panel.getBoundingClientRect()
  const overlaps = box.left < bounds.right && box.right > bounds.left
  article.style.setProperty(
    "--docs-review-clearance",
    (overlaps ? innerHeight - box.top : 72) + "px",
  )
  return overlaps ? box.top : innerHeight
}

export function articleViewport(panel: HTMLElement) {
  const article = document.getElementById("main")!
  const scroller = /auto|scroll/.test(getComputedStyle(article).overflowY) ? article : window
  const bounds = article.getBoundingClientRect()
  let top = Math.max(0, bounds.top)
  let bottom = Math.min(window.innerHeight, bounds.bottom)
  if (panel.hasAttribute("data-compact")) {
    bottom = Math.min(bottom, reserveTray(article, panel, bounds))
    const dock = document
      .querySelector(".docs-arrange-dock, .docs-dev-dock:not([inert])")
      ?.getBoundingClientRect()
    if (dock && dock.right > bounds.left && dock.left < bounds.right) {
      if (dock.top > window.innerHeight / 2) bottom = Math.min(bottom, dock.top)
      else top = Math.max(top, dock.bottom)
    }
  }
  return { scroller, top, bottom }
}

// Selecting from the list should expose the actual block above the tray.
// Leave the reader's scroll position alone when it is already in view.
export function revealPicked(panel: HTMLElement) {
  const picked = document.querySelector<HTMLElement>("#main [data-docs-picked]")
  if (!picked || !panel.isConnected) return
  const { scroller, top, bottom } = articleViewport(panel)
  const area = picked.getBoundingClientRect()
  if (bottom - top < 44 || (area.top >= top + 6 && area.bottom <= bottom - 6)) return
  const offset = area.top - top - Math.max(10, (bottom - top - area.height) / 2)
  scroller.scrollBy({ top: offset, behavior: "instant" })
}

// Borrow the outline's space and leave the article and the navigation tree
// mounted. Sites without a visible rail get the same controls in a short tray.
export function place(
  panel: HTMLElement,
  setOverlay?: (over: boolean) => void,
  reposition?: (cause: "viewport" | "panel") => void,
) {
  const article = document.getElementById("main")
  const outline = document.querySelector<HTMLElement>(
    '[data-docs-page-region="outline"] [data-slot="docs-outline"], aside[data-docs-page-region="outline"]',
  )
  const dock = document.querySelector<HTMLElement>(".docs-dev-dock")
  const viewport = window.visualViewport
  function update() {
    const rect = outline?.getBoundingClientRect()
    const rail =
      rect && rect.width >= 232 && rect.height >= 320 && rect.left >= 0 && rect.right <= innerWidth
    // A tablet can still have its navigation rail open. Use the space left
    // after that rail, not the width of the whole screen, to fit a third column.
    const start = !rail && article ? Math.max(0, article.getBoundingClientRect().left) : 0
    const available = innerWidth - start
    const wide =
      !rail && innerHeight >= 600 && innerWidth >= 560 && available >= 512 && available < 720
    outline?.toggleAttribute("data-docs-review-covered", !!rail)
    panel.toggleAttribute("data-compact", !rail)
    panel.toggleAttribute("data-wide", wide)
    if (wide) panel.style.setProperty("--review-start", start + "px")
    setOverlay?.(!rail && (wide || innerWidth < 560))
    if (rect && rail) {
      panel.style.setProperty("--review-width", rect.width + "px")
      panel.style.setProperty("--review-left", rect.left + "px")
      panel.style.setProperty("--review-top", Math.max(0, rect.top) + "px")
      panel.style.setProperty(
        "--review-height",
        Math.min(rect.bottom, innerHeight) - Math.max(0, rect.top) + "px",
      )
    }
    panel.toggleAttribute("data-above", Number(dock?.dataset.dock ?? "4") < 3)
    if (!rail && article) {
      const keyboard =
        viewport?.scale === 1 ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0
      panel.style.setProperty("--review-keyboard", keyboard + "px")
      if (panel.isConnected) reserveTray(article, panel)
    } else article?.style.removeProperty("--docs-review-clearance")
  }
  function resize() {
    update()
    reposition?.("viewport")
  }
  let frame = 0
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    // Opening a component can grow a short tray into a full form. Reveal
    // again after its new clearance makes the last block scrollable.
    frame = requestAnimationFrame(() => {
      update()
      reposition?.("panel")
    })
  })
  if (outline) observer.observe(outline)
  observer.observe(panel)
  const position = new MutationObserver(resize)
  if (dock) position.observe(dock, { attributeFilter: ["data-dock"] })
  window.addEventListener("resize", resize)
  window.addEventListener("scroll", update, { passive: true })
  viewport?.addEventListener("resize", resize)
  viewport?.addEventListener("scroll", update)
  update()
  onCleanup(() => {
    window.removeEventListener("resize", resize)
    window.removeEventListener("scroll", update)
    viewport?.removeEventListener("resize", resize)
    viewport?.removeEventListener("scroll", update)
    observer.disconnect()
    cancelAnimationFrame(frame)
    position.disconnect()
    outline?.removeAttribute("data-docs-review-covered")
    article?.style.removeProperty("--docs-review-clearance")
  })
}
