import { findSurfaceAnchor } from "./anchor-navigation.js"

export function createChoiceBehavior(
  values: readonly string[],
  options: {
    current(): string | undefined
    available(value: string): boolean
    select(value: string): void
  },
) {
  return {
    selected() {
      const current = options.current()
      if (current !== undefined)
        return values.includes(current) && options.available(current) ? current : null
      return values.find((value) => options.available(value)) ?? null
    },
    available(value: string) {
      return values.includes(value) && options.available(value)
    },
    select(value: string) {
      if (!values.includes(value) || !options.available(value)) return false
      options.select(value)
      return true
    },
  }
}

export interface ChoiceSource {
  current(): string | undefined
  available(value: string): boolean
  select(value: string): void
  subscribe(listener: () => void): () => void
}

export function contentTabValue(
  index: number,
  label: string,
  options: { value?: string; preference?: string; install?: boolean },
) {
  return (
    options.value ??
    (options.install ? label.toLowerCase() : options.preference ? label : String(index))
  )
}

export function createContentTabsModel(
  panels: readonly { value: string; label: string }[],
  source?: ChoiceSource,
) {
  const choice = createChoiceBehavior(
    panels.map((panel) => panel.value),
    {
      current: () => source?.current(),
      available: (value) => source?.available(value) ?? true,
      select: (value) => source?.select(value),
    },
  )
  if (
    !panels.length ||
    panels.some((panel) => !panel.label) ||
    new Set(panels.map((panel) => panel.value)).size !== panels.length
  )
    return
  return {
    ...choice,
    label: panels.map((panel) => panel.label).join(" / "),
    subscribe: source?.subscribe,
  }
}

export function accordionPanelValue(target: HTMLElement, host: HTMLElement) {
  for (let item: HTMLElement | null = target; item && item !== host; item = item.parentElement) {
    const value = item.dataset.docsAccordionValue
    if (value !== undefined && item.closest("[data-docs-accordions]") === host) return value
  }
}

export function watchContentPanelAnchor(
  surface: HTMLElement,
  locate: (target: HTMLElement) => string | undefined,
  select: (value: string) => boolean,
  signal: AbortSignal,
) {
  const window = surface.ownerDocument.defaultView!
  let frame = 0
  function sync() {
    const hash = window.location.hash
    if (!hash) return
    let anchor: string
    try {
      anchor = decodeURIComponent(hash.slice(1))
    } catch {
      return
    }
    const target = findSurfaceAnchor(surface, anchor)
    const value = target && locate(target)
    if (value == null || !select(value)) return
    window.cancelAnimationFrame(frame)
    frame = window.requestAnimationFrame(() => {
      const current = findSurfaceAnchor(surface, anchor)
      if (current?.getClientRects().length) current.scrollIntoView()
    })
  }
  if (signal.aborted) return
  window.addEventListener("hashchange", sync, { signal })
  signal.addEventListener("abort", () => window.cancelAnimationFrame(frame), { once: true })
  sync()
}

export { watchContentPanelAnchor as watchContentTabAnchor }
