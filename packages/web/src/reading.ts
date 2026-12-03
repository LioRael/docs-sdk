import { readingContext, type ReadingPreferences } from "@docs-sdk-dev/core/reader"
import type { Context } from "@docs-sdk-dev/core"

export interface ReadingPreferenceHost {
  read(): Context
  change?(name: string, value: string): void
  allowed?(name: string, value: string): boolean
  subscribe?(name: string, notify: () => void): () => void
}

export function createReadingPreferences(policy: ReadingPreferences, host: ReadingPreferenceHost) {
  const choices = (name: string) => (Object.hasOwn(policy, name) ? policy[name]!.values : [])
  const available = (name: string, value: string) =>
    !!host.change && choices(name).includes(value) && (host.allowed?.(name, value) ?? true)
  return {
    choices,
    available,
    subscribe: (name: string, notify: () => void) => host.subscribe?.(name, notify) ?? (() => {}),
    current(name: string) {
      if (!Object.hasOwn(policy, name)) return undefined
      const value = host.read()[name]
      if (value !== undefined && !choices(name).includes(value)) return undefined
      return readingContext(
        { [name]: policy[name]! },
        value === undefined ? {} : { [name]: value },
      )[name]
    },
    select(name: string, value: string) {
      if (!available(name, value)) return false
      host.change!(name, value)
      return true
    },
  }
}

export function readingProgressValue(value?: number | null) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : null
}

export function readingScrollRoot(surface: HTMLElement) {
  return (
    surface.closest<HTMLElement>("[data-docs-scroll-root]") ??
    Array.from(surface.querySelectorAll<HTMLElement>("[data-docs-scroll-root]")).find(
      (root) => root.closest("[data-docs-page]") === surface,
    )
  )
}

function readingArticle(marker: HTMLElement) {
  const surface = marker.closest<HTMLElement>("[data-docs-page]")
  if (!surface) return marker.closest("article")
  const nearest = marker.closest("article")
  if (nearest && surface.contains(nearest)) return nearest
  const local = (selector: string) =>
    Array.from(surface.querySelectorAll<HTMLElement>(selector)).find(
      (element) => element.closest("[data-docs-page]") === surface,
    )
  return local("[data-docs-reading-content]") ?? local("article") ?? surface
}

/** Measure a document relative to the host's scroll surface. The subscription belongs to the supplied lifetime. */
export function observeReadingProgress(
  article: HTMLElement,
  notify: (percent: number) => void,
  options: { signal: AbortSignal; viewport?: HTMLElement },
) {
  const win = article.ownerDocument.defaultView
  if (!win || options.signal.aborted) return
  const { viewport, signal } = options
  const target = viewport ?? win
  let frame: number | undefined
  let last: number | undefined
  function update() {
    frame = undefined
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
    if (!signal.aborted) frame ??= win!.requestAnimationFrame(update)
  }
  target.addEventListener("scroll", schedule, { passive: true, signal })
  win.addEventListener("resize", schedule, { signal })
  const observer = win.ResizeObserver && new win.ResizeObserver(schedule)
  observer?.observe(article)
  if (viewport) observer?.observe(viewport)
  signal.addEventListener(
    "abort",
    () => {
      observer?.disconnect()
      if (frame !== undefined) win.cancelAnimationFrame(frame)
    },
    { once: true },
  )
  update()
}
export function observeDocumentReadingProgress(
  marker: HTMLElement,
  notify: (percent: number) => void,
  options: {
    signal: AbortSignal
    article?(): HTMLElement | undefined
    viewport?(): HTMLElement | undefined
  },
) {
  const win = marker.ownerDocument.defaultView
  if (!win || options.signal.aborted) return
  const surface = marker.closest<HTMLElement>("[data-docs-page]") ?? marker.closest("article")
  let current:
    { article: HTMLElement; viewport?: HTMLElement; lifetime: AbortController } | undefined
  function refresh() {
    const article = options.article?.() ?? readingArticle(marker)
    const viewport = options.viewport?.() ?? (surface ? readingScrollRoot(surface) : undefined)
    if (!article || (current?.article === article && current.viewport === viewport)) return
    current?.lifetime.abort()
    const lifetime = new win!.AbortController()
    current = { article, viewport, lifetime }
    observeReadingProgress(article, notify, { signal: lifetime.signal, viewport })
  }
  const observer = new win.MutationObserver(refresh)
  observer.observe(surface ?? marker, { childList: true, subtree: true })
  options.signal.addEventListener(
    "abort",
    () => {
      observer.disconnect()
      current?.lifetime.abort()
    },
    { once: true },
  )
  refresh()
}
