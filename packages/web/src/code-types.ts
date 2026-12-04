/**
 * Show the type of a code identifier from Twoslash while a reader points at it or focuses it. The type travels in
 * the identifier's `data-docs-type` attribute, so the tooltip needs no request.
 *
 * Keyboard readers reach the types through one Tab stop per code block, on its first typed identifier; the arrow
 * keys, Home and End move between identifiers, and the focused one shows its type and is described by the tooltip.
 * Pointer readers see the type while they point. The tooltip ignores the pointer, closes on Escape or when the
 * identifier loses the pointer and focus, and follows a focused identifier when the page scrolls.
 */

const blockSelector = "pre[data-docs-twoslash]"
const typeSelector = `${blockSelector} [data-docs-type]`

let active: { users: number; stop: () => void } | undefined

/**
 * Enable the tooltip for every Twoslash block in the document, including blocks this call has not seen before.
 * Calls share one tooltip; it is removed when every caller's signal has aborted.
 */
export function mountCodeTypes(signal: AbortSignal, root: Document = document) {
  if (signal.aborted) return
  for (const block of root.querySelectorAll<HTMLElement>(blockSelector)) prepare(block)
  active ??= start(root)
  active.users++
  signal.addEventListener(
    "abort",
    () => {
      if (active && --active.users === 0) {
        active.stop()
        active = undefined
      }
    },
    { once: true },
  )
}

function identifiers(block: Element) {
  return [...block.querySelectorAll<HTMLElement>("[data-docs-type]")]
}

function prepare(block: HTMLElement) {
  if (block.hasAttribute("data-docs-code-types")) return
  block.setAttribute("data-docs-code-types", "")
  identifiers(block).forEach((element, index) => {
    element.tabIndex = index ? -1 : 0
  })
}

function start(root: Document) {
  const controller = new AbortController()
  const { signal } = controller
  const tooltip = root.createElement("div")
  tooltip.className = "docs-code-tooltip"
  tooltip.id = "docs-code-tooltip"
  tooltip.setAttribute("role", "tooltip")
  tooltip.hidden = true
  root.body.append(tooltip)
  let target: HTMLElement | undefined

  const hide = () => {
    target?.removeAttribute("aria-describedby")
    target = undefined
    tooltip.hidden = true
  }
  const place = () => {
    if (!target) return
    const view = root.defaultView!
    const anchor = target.getBoundingClientRect()
    const box = tooltip.getBoundingClientRect()
    const left = Math.max(8, Math.min(anchor.left, view.innerWidth - box.width - 8))
    const below = anchor.bottom + 6
    const top = below + box.height > view.innerHeight - 8 ? anchor.top - box.height - 6 : below
    tooltip.style.left = `${left}px`
    tooltip.style.top = `${Math.max(8, top)}px`
  }
  const show = (element: HTMLElement) => {
    if (element === target) return
    hide()
    target = element
    const type = root.createElement("code")
    type.textContent = element.dataset.docsType ?? ""
    const nodes: Node[] = [type]
    if (element.dataset.docsTypeDocs) {
      const docs = root.createElement("p")
      docs.textContent = element.dataset.docsTypeDocs
      nodes.push(docs)
    }
    tooltip.replaceChildren(...nodes)
    tooltip.hidden = false
    element.setAttribute("aria-describedby", tooltip.id)
    place()
  }
  const typed = (node: EventTarget | null) =>
    node instanceof Element ? node.closest<HTMLElement>(typeSelector) : null

  const pointAt = (event: PointerEvent) => {
    const element = typed(event.target)
    if (element) show(element)
    else if (target && target !== root.activeElement) hide()
  }
  root.addEventListener("pointerover", pointAt, { signal })
  root.addEventListener("pointermove", pointAt, { signal })
  root.addEventListener(
    "pointerout",
    (event) => {
      if (
        target &&
        target !== root.activeElement &&
        !(event.relatedTarget instanceof Node && target.contains(event.relatedTarget))
      )
        hide()
    },
    { signal },
  )
  root.addEventListener(
    "focusin",
    (event) => {
      const element = typed(event.target)
      if (element) show(element)
    },
    { signal },
  )
  root.addEventListener(
    "focusout",
    (event) => {
      if (target && event.target === target) hide()
    },
    { signal },
  )
  root.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") return hide()
      const element = typed(event.target)
      const block = element?.closest(blockSelector)
      if (!element || !block || event.altKey || event.ctrlKey || event.metaKey) return
      if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return
      const all = identifiers(block)
      const index = all.indexOf(element)
      const next =
        event.key === "ArrowRight"
          ? all[index + 1]
          : event.key === "ArrowLeft"
            ? all[index - 1]
            : event.key === "Home"
              ? all[0]
              : all.at(-1)
      event.preventDefault()
      if (!next || next === element) return
      element.tabIndex = -1
      next.tabIndex = 0
      next.focus()
    },
    { signal },
  )
  root.defaultView!.addEventListener(
    "scroll",
    () => {
      if (target && (target === root.activeElement || target.matches(":hover"))) place()
      else hide()
    },
    { capture: true, passive: true, signal },
  )
  const initial =
    typed(root.activeElement) ??
    (root.defaultView?.matchMedia("(hover: hover)").matches
      ? root.querySelector<HTMLElement>(typeSelector + ":hover")
      : null)
  if (initial) show(initial)
  return {
    users: 0,
    stop() {
      hide()
      controller.abort()
      tooltip.remove()
    },
  }
}
