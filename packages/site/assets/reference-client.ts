import { fill } from "@docs-sdk-dev/web/client-labels"
import {
  findSurfaceAnchor,
  fragmentAnchor,
  isPrimaryNavigation,
} from "@docs-sdk-dev/web/anchor-navigation"

export function mount(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  const drawers = [...root.querySelectorAll<HTMLDetailsElement>("[data-reference-grid] > details")]
  const trigger = drawers[0]?.querySelector("summary")
  const article = root.querySelector("main")
  let compact: boolean | undefined
  function resize() {
    const narrow = !!trigger?.getClientRects().length
    if (compact === narrow) return
    compact = narrow
    for (const drawer of drawers) drawer.open = !narrow
    if (article) article.inert = false
  }
  resize()
  // Reloading a fragment can restore the window but leave the nested article at the top.
  const anchor = fragmentAnchor(location.hash)
  if (article && anchor && !article.scrollTop)
    findSurfaceAnchor(article, anchor)?.scrollIntoView({ behavior: "instant" })
  if (trigger) {
    const observer = new ResizeObserver(resize)
    observer.observe(trigger)
    signal.addEventListener("abort", () => observer.disconnect(), { once: true })
  }
  for (const drawer of drawers) {
    drawer.addEventListener(
      "toggle",
      () => {
        if (article) article.inert = !!compact && drawers.some((item) => item.open)
        if (!drawer.open) return
        if (compact) for (const other of drawers) if (other !== drawer) other.open = false
        revealModule(drawer)
      },
      { signal },
    )
    drawer.addEventListener(
      "click",
      (event) => {
        if (
          compact &&
          isPrimaryNavigation(event) &&
          event.target instanceof Element &&
          event.target.closest("a[href]")
        ) {
          drawer.open = false
          if (article) article.inert = false
        }
      },
      { signal },
    )
    drawer.addEventListener(
      "keydown",
      (event) => {
        if (compact && event.key === "Escape" && drawer.open) {
          drawer.open = false
          drawer.querySelector("summary")?.focus()
        }
      },
      { signal },
    )
  }
  function revealModule(surface: Element) {
    const current = surface.querySelector<HTMLElement>(
      '[data-reference-nav] a[aria-current="page"]',
    )
    const box = current?.closest("[data-reference-nav] > div")
    if (!current || !box?.clientHeight) return
    const item = current.getBoundingClientRect()
    const bounds = box.getBoundingClientRect()
    if (item.top < bounds.top || item.bottom > bounds.bottom)
      box.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2
  }
  revealModule(root)
  const field = root.querySelector<HTMLElement>("[data-reference-filter]")
  const input = field?.querySelector("input")
  const count = field?.querySelector("span")
  const panel = root.querySelector<HTMLElement>("[data-reference-index] nav")
  const empty = panel?.querySelector<HTMLElement>("[data-reference-empty]")
  if (!field || !input || !count || !panel || !empty) return
  const links = [...panel.querySelectorAll<HTMLAnchorElement>("a[href]")]
  const rows = links.map((link) => ({
    link,
    text: (link.title + " " + link.textContent).toLowerCase(),
  }))
  field.hidden = false
  const filter = () => {
    const query = input.value.trim().toLowerCase()
    let total = 0
    for (const { link, text } of rows) {
      const omit = !text.includes(query)
      link.toggleAttribute("data-filtered", omit)
      if (!omit && !link.hidden) total++
    }
    count.textContent = String(total)
    empty.textContent = total
      ? ""
      : fill(empty.dataset.referenceEmpty!, { query: input.value.trim() })
    panel.scrollTop = 0
    if (!query) panel.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" })
  }
  input.addEventListener("input", filter, { signal })
  input.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" && event.key !== "ArrowDown") return
      event.preventDefault()
      const first = links.find((link) => !link.hidden && !link.hasAttribute("data-filtered"))
      if (event.key === "Enter") first?.click()
      else first?.focus()
    },
    { signal },
  )
  panel.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
      event.preventDefault()
      const shown = links.filter((link) => !link.hidden && !link.hasAttribute("data-filtered"))
      const next =
        shown.findIndex((link) => link === event.target) + (event.key === "ArrowUp" ? -1 : 1)
      if (next < 0) input.focus()
      else shown[next]?.focus()
    },
    { signal },
  )
  filter()
}
