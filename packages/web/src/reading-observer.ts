export interface ReadingBookmark {
  /** A host-specific session storage key for this pane and document. */
  key: string
  /** Selector for stable content anchors within the article. */
  selector: string
  /** Store an explicit end flag for readers that distinguish it from the scroll ratio. */
  endFlag?: boolean
}

/** Measure a document relative to the host's scroll surface. The subscription belongs to the supplied lifetime. */
function observeReadingProgress(
  article: HTMLElement,
  notify: (percent: number) => void,
  options: {
    signal: AbortSignal
    viewport?: HTMLElement
    bookmark?: ReadingBookmark
  },
) {
  const win = article.ownerDocument.defaultView
  if (!win || options.signal.aborted) {
    return
  }
  const { viewport, signal } = options
  const bookmark =
    options.bookmark && viewport?.contains(article) && viewport !== win.document.scrollingElement
      ? readingPosition(article, viewport, options.bookmark)
      : undefined
  const target = viewport ?? win
  let frame: number | undefined
  let last: number | undefined
  function update() {
    frame = undefined
    bookmark?.restore()
    const box = article.getBoundingClientRect()
    const top = viewport ? viewport.getBoundingClientRect().top + viewport.clientTop : 0
    const height = viewport ? viewport.clientHeight : win!.innerHeight
    const percent =
      box.height <= height
        ? box.bottom <= top + height
          ? 100
          : 0
        : Math.round(Math.max(0, Math.min(1, (top - box.top) / (box.height - height))) * 100)
    if (percent !== last) {
      last = percent
      notify(percent)
    }
  }
  function schedule() {
    if (!signal.aborted) {
      frame ??= win!.requestAnimationFrame(update)
    }
  }
  // Keep visual progress on the animation frame, but measure anchors only at rest.
  target.addEventListener(
    "scroll",
    () => {
      bookmark?.scheduleSave()
      schedule()
    },
    { passive: true, signal },
  )
  if (bookmark) {
    win.addEventListener("pagehide", bookmark.flush, { signal })
  }
  win.addEventListener("resize", schedule, { signal })
  const observer = win.ResizeObserver && new win.ResizeObserver(schedule)
  observer?.observe(article)
  if (viewport) {
    observer?.observe(viewport)
  }
  signal.addEventListener(
    "abort",
    () => {
      bookmark?.flush()
      observer?.disconnect()
      if (frame !== undefined) {
        win.cancelAnimationFrame(frame)
      }
    },
    { once: true },
  )
  update()
}

// Only embedded panes opt into bookmarks. The browser owns document history.
function readingPosition(
  article: HTMLElement,
  pane: HTMLElement,
  { key: name, selector, endFlag }: ReadingBookmark,
) {
  const win = pane.ownerDocument.defaultView
  if (!win) {
    return
  }
  const top = () => pane.getBoundingClientRect().top + pane.clientTop
  const blocks = () => article.querySelectorAll<HTMLElement>(selector)
  let restored = false
  let timer: number | undefined
  let scrollTop = 0
  let max = 0

  function restore() {
    if (restored || !pane.clientHeight || !article.getClientRects().length) {
      return
    }
    restored = true
    try {
      const saved: unknown = JSON.parse(win!.sessionStorage.getItem(name) ?? "null")
      if (
        !saved ||
        typeof saved !== "object" ||
        !("ratio" in saved) ||
        typeof saved.ratio !== "number" ||
        !Number.isFinite(saved.ratio) ||
        saved.ratio <= 0 ||
        saved.ratio > 1
      ) {
        return
      }
      if (saved.ratio === 1 || (endFlag && "end" in saved && saved.end === true)) {
        pane.scrollTop = pane.scrollHeight
        return
      }
      if ("offset" in saved && typeof saved.offset === "number" && Number.isFinite(saved.offset)) {
        const list = blocks()
        const anchor =
          "id" in saved && saved.id
            ? Array.from(list).find((el) => (el.dataset.readingId || el.id) === saved.id)
            : "index" in saved && typeof saved.index === "number"
              ? list[saved.index]
              : undefined
        if (anchor) {
          pane.scrollTop += anchor.getBoundingClientRect().top - top() - saved.offset
          return
        }
      }
      pane.scrollTop = (pane.scrollHeight - pane.clientHeight) * saved.ratio
    } catch {
      // Session storage can be unavailable in a private or embedded context.
    }
  }

  function flush() {
    if (!restored) {
      return
    }
    // Navigation can precede the last scroll event. Prefer current geometry
    // while connected, otherwise use the last scroll snapshot.
    const visible =
      article.isConnected && pane.clientHeight > 0 && article.getClientRects().length > 0
    if (timer === undefined && (!visible || pane.scrollTop === scrollTop)) {
      return
    }
    win!.clearTimeout(timer)
    timer = undefined
    if (visible) {
      max = pane.scrollHeight - pane.clientHeight
      if (max < 1) {
        return
      }
      scrollTop = Math.min(pane.scrollTop, max)
    }
    try {
      if (scrollTop <= 0) {
        win!.sessionStorage.removeItem(name)
        return
      }
      // A removed or hidden pane can no longer supply paragraph geometry.
      const end = scrollTop >= max - 1
      const position = endFlag
        ? { end, ratio: scrollTop / max }
        : { ratio: end ? 1 : scrollTop / max }
      if (!visible) {
        win!.sessionStorage.setItem(name, JSON.stringify(position))
        return
      }
      const edge = top()
      const list = blocks()
      let index = 0
      while (index < list.length && list[index]!.getBoundingClientRect().bottom <= edge) {
        index++
      }
      const block = list[index]
      win!.sessionStorage.setItem(
        name,
        JSON.stringify({
          ...position,
          index,
          id: block?.dataset.readingId || block?.id,
          offset: block ? block.getBoundingClientRect().top - edge : undefined,
        }),
      )
    } catch {
      // Reading progress still works when storage is blocked.
    }
  }

  function scheduleSave() {
    if (!restored || !pane.clientHeight) {
      return
    }
    const range = pane.scrollHeight - pane.clientHeight
    if (range < 1) {
      return
    }
    max = range
    scrollTop = Math.min(pane.scrollTop, max)
    win!.clearTimeout(timer)
    timer = win!.setTimeout(flush, 120)
  }
  return { restore, scheduleSave, flush }
}

export { observeReadingProgress }
