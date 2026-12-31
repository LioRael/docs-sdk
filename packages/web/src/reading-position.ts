// Only explicitly opted-in embedded panes own a bookmark. The browser owns page history.
export function readingPosition(article: HTMLElement, pane: HTMLElement, key: string) {
  const win = pane.ownerDocument.defaultView
  const name = "docs-sdk:reading:" + key
  const top = () => pane.getBoundingClientRect().top + pane.clientTop
  const blocks = () =>
    article.querySelectorAll<HTMLElement>("[data-reading-id],h1,h2,h3,h4,h5,h6,p,li,pre")
  const id = (block: HTMLElement) => block.dataset.readingId || block.id
  let restored = false

  function restore() {
    if (restored || !pane.clientHeight || !article.getClientRects().length) return
    restored = true
    try {
      const raw = win?.sessionStorage.getItem(name)
      if (!raw) return
      const saved: unknown = JSON.parse(raw)
      if (
        !saved ||
        typeof saved !== "object" ||
        !("ratio" in saved) ||
        typeof saved.ratio !== "number" ||
        !(saved.ratio > 0 && saved.ratio <= 1)
      )
        return
      const max = pane.scrollHeight - pane.clientHeight
      if (
        saved.ratio < 1 &&
        "offset" in saved &&
        typeof saved.offset === "number" &&
        Number.isFinite(saved.offset)
      ) {
        const list = blocks()
        const anchor =
          "id" in saved && saved.id
            ? Array.from(list).find((el) => id(el) === saved.id)
            : "index" in saved && typeof saved.index === "number"
              ? list[saved.index]
              : undefined
        if (anchor) {
          pane.scrollTop += anchor.getBoundingClientRect().top - top() - saved.offset
          return
        }
      }
      pane.scrollTop = max * saved.ratio
    } catch {
      // Storage may be unavailable in an embedded or private browsing context.
    }
  }

  function save() {
    const max = pane.scrollHeight - pane.clientHeight
    if (!restored || !pane.clientHeight || max <= 0 || !article.isConnected) return
    try {
      if (pane.scrollTop <= 0) {
        win?.sessionStorage.removeItem(name)
        return
      }
      const edge = top()
      const list = blocks()
      let index = 0
      while (index < list.length && list[index]!.getBoundingClientRect().bottom <= edge) index++
      const block = list[index]
      const ratio = pane.scrollTop >= max - 1 ? 1 : pane.scrollTop / max
      win?.sessionStorage.setItem(
        name,
        JSON.stringify({
          ratio,
          index,
          id: block && id(block),
          offset: block && block.getBoundingClientRect().top - edge,
        }),
      )
    } catch {
      // Progress still works if this origin cannot write a bookmark.
    }
  }
  return { restore, save }
}
