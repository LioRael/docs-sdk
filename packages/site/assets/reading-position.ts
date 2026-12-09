type ReadingPosition = [left: number, top: number]
type ReadingMarker = { id: string; index: number; tag: string; text: string; offset: number }

export type SavedReading = { position: ReadingPosition; marker?: ReadingMarker }

export function readingBlocks(paper: HTMLElement) {
  return Array.from(paper.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6,p,li,pre,figcaption,td"))
}

export function captureReadingMarker(
  paper: HTMLElement | undefined,
  blocks = readingBlocks,
): ReadingMarker | undefined {
  if (!paper || paper.scrollTop <= 1) return
  const top = paper.getBoundingClientRect().top
  const line = top + 24
  for (const [index, block] of blocks(paper).entries()) {
    const box = block.getBoundingClientRect()
    if (box.bottom <= line || !box.height) continue
    if (box.top > line + 80) return
    const text = block.textContent.trim().slice(0, 80)
    if (text) return { id: block.id, index, tag: block.tagName, text, offset: box.top - top }
  }
}

export function readReadingPosition(entry: string, href: string): SavedReading | undefined {
  try {
    const raw = sessionStorage.getItem("docs-sdk:article-position:" + entry)
    if (!raw) return
    const saved = JSON.parse(raw) as Partial<SavedReading> & { href?: string }
    if (
      saved.href === href &&
      Array.isArray(saved.position) &&
      saved.position.length === 2 &&
      saved.position.every(Number.isFinite)
    )
      return { position: saved.position, marker: saved.marker }
  } catch {
    // Storage can be disabled by the browser.
  }
}

export function saveReadingPosition(paper: HTMLElement, entry: string, href: string) {
  try {
    sessionStorage.setItem(
      "docs-sdk:article-position:" + entry,
      JSON.stringify({
        href,
        position: [paper.scrollLeft, paper.scrollTop],
        marker: captureReadingMarker(paper),
      }),
    )
  } catch {
    // Storage can be disabled by the browser.
  }
}
