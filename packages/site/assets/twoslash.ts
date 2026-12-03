/**
 * Show the type of a code identifier from twoslashTheme while a reader points at it. The type travels in the
 * identifier's `data-docs-type` attribute, so the tooltip needs no request; it ignores the pointer and closes on
 * Escape, scrolling or leaving the identifier. Moving the pointer again after a scroll shows it again.
 */
export function mount(signal: AbortSignal) {
  const tooltip = document.createElement("div")
  tooltip.className = "docs-code-tooltip"
  tooltip.id = "docs-code-tooltip"
  tooltip.setAttribute("role", "tooltip")
  tooltip.hidden = true
  document.body.append(tooltip)
  let target: HTMLElement | undefined

  const hide = () => {
    target?.removeAttribute("aria-describedby")
    target = undefined
    tooltip.hidden = true
  }
  const show = (element: HTMLElement) => {
    if (element === target) return
    hide()
    target = element
    const type = document.createElement("code")
    type.textContent = element.dataset.docsType ?? ""
    const nodes: Node[] = [type]
    if (element.dataset.docsTypeDocs) {
      const docs = document.createElement("p")
      docs.textContent = element.dataset.docsTypeDocs
      nodes.push(docs)
    }
    tooltip.replaceChildren(...nodes)
    tooltip.hidden = false
    element.setAttribute("aria-describedby", tooltip.id)
    const anchor = element.getBoundingClientRect()
    const box = tooltip.getBoundingClientRect()
    const left = Math.max(8, Math.min(anchor.left, innerWidth - box.width - 8))
    const below = anchor.bottom + 6
    const top = below + box.height > innerHeight - 8 ? anchor.top - box.height - 6 : below
    tooltip.style.left = `${left}px`
    tooltip.style.top = `${Math.max(8, top)}px`
  }

  document.addEventListener(
    "pointermove",
    (event) => {
      const element =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("pre[data-docs-twoslash] [data-docs-type]")
          : null
      if (element) show(element)
      else if (target) hide()
    },
    { signal },
  )
  document.addEventListener(
    "pointerout",
    (event) => {
      if (target && !(event.relatedTarget instanceof Node && target.contains(event.relatedTarget)))
        hide()
    },
    { signal },
  )
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") hide()
    },
    { signal },
  )
  addEventListener("scroll", hide, { capture: true, passive: true, signal })
  signal.addEventListener("abort", () => tooltip.remove(), { once: true })
}
