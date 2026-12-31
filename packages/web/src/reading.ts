import { readingPosition } from "./reading-position.js"
import type {
  DocumentationClientEvents,
  DocumentationEventSubject,
} from "@docs-sdk-dev/core/events"
import { readingScrollRoot } from "./anchor-navigation.js"
export { readingScrollRoot } from "./anchor-navigation.js"
import { readingContext, type PreferenceChoices } from "@docs-sdk-dev/reader"
import type { Context } from "@docs-sdk-dev/core"

export interface ReadingPreferenceHost {
  read(): Context
  events?: DocumentationClientEvents
  change?(name: string, value: string): void
  allowed?(name: string, value: string): boolean
  subscribe?(name: string, notify: () => void): () => void
}

export function createReadingPreferences(policy: PreferenceChoices, host: ReadingPreferenceHost) {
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
      const before = host.read()[name]
      host.change!(name, value)
      const events = host.events
      if (before !== value && events?.visibility === "public") {
        const subject = events.subject?.()
        if (subject)
          void events.channel.emit("context.changed", { subject, dimension: name }, events)
      }
      return true
    },
  }
}

export function readingProgressValue(value?: number | null) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : null
}

function readingArticle(marker: HTMLElement) {
  const surface = marker.closest<HTMLElement>("[data-docs-page]")
  if (!surface) return marker.closest("article")
  const nearest = marker.closest("article")
  const local = (selector: string) =>
    Array.from(surface.querySelectorAll<HTMLElement>(selector)).find(
      (element) => element.closest("[data-docs-page]") === surface,
    )
  return (
    local("[data-docs-reading-content]") ??
    (nearest && surface.contains(nearest) ? nearest : (local("article") ?? surface))
  )
}

/** Measure a document relative to the host's scroll surface. The subscription belongs to the supplied lifetime. */
export function observeReadingProgress(
  article: HTMLElement,
  notify: (percent: number) => void,
  options: { signal: AbortSignal; viewport?: HTMLElement; storageKey?: string },
) {
  const win = article.ownerDocument.defaultView
  if (!win || options.signal.aborted) return
  const { viewport, signal } = options
  const bookmark =
    options.storageKey && viewport?.contains(article) && viewport !== win.document.scrollingElement
      ? readingPosition(article, viewport, options.storageKey)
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
    if (!signal.aborted) frame ??= win!.requestAnimationFrame(update)
  }
  if (bookmark) {
    // Persist at rest rather than measuring every paragraph on every scroll frame.
    let timer: number | undefined
    const flush = () => {
      win.clearTimeout(timer)
      timer = undefined
      bookmark.save()
    }
    target.addEventListener(
      "scroll",
      () => {
        win.clearTimeout(timer)
        timer = win.setTimeout(flush, 120)
      },
      { passive: true, signal },
    )
    win.addEventListener("pagehide", flush, { signal })
    signal.addEventListener(
      "abort",
      () => {
        if (timer !== undefined) flush()
      },
      { once: true },
    )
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
    storageKey?: string
  },
) {
  const win = marker.ownerDocument.defaultView
  if (!win || options.signal.aborted) return
  const surface = marker.closest<HTMLElement>("[data-docs-page]") ?? marker.closest("article")
  let current:
    { article: HTMLElement; viewport?: HTMLElement; lifetime: AbortController } | undefined
  function refresh() {
    const article = options.article?.() ?? readingArticle(marker)
    const pane = options.viewport?.()
    const viewport = pane ?? (surface ? readingScrollRoot(surface) : undefined)
    if (current && current.article === article && current.viewport === viewport) return
    if (!article) {
      current?.lifetime.abort()
      current = undefined
      return
    }
    current?.lifetime.abort()
    const lifetime = new win!.AbortController()
    current = { article, viewport, lifetime }
    observeReadingProgress(article, notify, {
      signal: lifetime.signal,
      viewport,
      storageKey: pane ? options.storageKey : undefined,
    })
  }
  const observer = new win.MutationObserver(refresh)
  observer.observe(surface ?? marker, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-docs-scroll-root", "data-docs-reading-content"],
  })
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

/** Observe reading progress for the document containing this element. */
export function createReadingProgressBehavior(
  element: HTMLElement,
  notify: (percent: number) => void,
  options: Omit<Parameters<typeof observeDocumentReadingProgress>[2], "signal"> & {
    signal?: AbortSignal
  } = {},
) {
  const lifetime = new element.ownerDocument.defaultView!.AbortController()
  observeDocumentReadingProgress(element, notify, {
    ...options,
    signal: options.signal ? AbortSignal.any([options.signal, lifetime.signal]) : lifetime.signal,
  })
  return { destroy: () => lifetime.abort() }
}

/** Pair one committed page with its outline observer using the same navigation lifetime. */
export function documentationReading(
  events: Omit<DocumentationClientEvents, "subject">,
  subject: DocumentationEventSubject,
  scope: object,
  soft = false,
) {
  const deliver = (key: string) => ({ ...events, once: { scope, key } })
  const documentKey = JSON.stringify([
    subject.document,
    subject.revision,
    Object.entries(subject.context ?? {}).sort(),
  ])
  if (events.visibility === "public") {
    void events.channel.emit("document.read", { subject }, deliver(documentKey))
    if (soft) void events.channel.emit("navigation.changed", { subject }, deliver(documentKey))
  }
  return {
    section(section: string | undefined) {
      if (section && events.visibility === "public")
        void events.channel.emit(
          "section.read",
          { subject: { ...subject, section } },
          deliver(JSON.stringify([documentKey, section])),
        )
    },
  }
}
