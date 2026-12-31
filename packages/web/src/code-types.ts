/**
 * Show the type of a code identifier from Twoslash while a reader points at it or focuses it. The type travels in
 * the identifier's `data-docs-type` attribute, so the tooltip needs no request.
 *
 * Keyboard readers reach the types through one Tab stop per code block, on its first typed identifier; the arrow
 * keys, Home and End move between identifiers, and the focused one shows its type and is described by the tooltip.
 * Pointer readers can move into the tooltip to select a type or read its documentation.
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

const tokenColor = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i

function writeType(code: HTMLElement, identifier: HTMLElement) {
  const { docsType: text = "", docsTypeColors: encoded } = identifier.dataset
  code.textContent = text
  const palette = identifier
    .closest<HTMLElement>(blockSelector)
    ?.dataset.docsTypePalette?.split(";")
  if (!encoded || !palette) return
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
  const digits = encoded.match(/[0-9A-Za-z_-]|~[0-9]+\./g)
  if (!digits || digits.length % 3 || digits.join("") !== encoded) return
  const value = (digit: string) =>
    digit[0] === "~" ? Number(digit.slice(1, -1)) : alphabet.indexOf(digit)
  const fragment = code.ownerDocument.createDocumentFragment()
  let offset = 0
  for (let i = 0; i < digits.length; i += 3) {
    const start = offset + value(digits[i]!)
    const end = start + value(digits[i + 1]!)
    const colors = palette[value(digits[i + 2]!)]
    if (start < offset || end <= start || end > text.length || !colors) return
    const [light = "", dark = ""] = colors.split(",")
    fragment.append(text.slice(offset, start))
    const token = code.ownerDocument.createElement("span")
    token.style.setProperty("--docs-token-light", tokenColor.test(light) ? light : "currentColor")
    token.style.setProperty("--docs-token-dark", tokenColor.test(dark) ? dark : "currentColor")
    token.textContent = text.slice(start, end)
    fragment.append(token)
    offset = end
  }
  fragment.append(text.slice(offset))
  code.replaceChildren(fragment)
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
  let selecting = false

  const hide = () => {
    target?.removeAttribute("aria-describedby")
    target = undefined
    selecting = false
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
    writeType(type, element)
    const nodes: Node[] = type.textContent ? [type] : []
    if (element.dataset.docsTypeDocs) {
      const docs = root.createElement("p")
      docs.textContent = element.dataset.docsTypeDocs
      nodes.push(docs)
    }
    tooltip.replaceChildren(...nodes)
    tooltip.hidden = false
    tooltip.scrollTop = 0
    element.setAttribute("aria-describedby", tooltip.id)
    place()
  }
  const typed = (node: EventTarget | null) =>
    node instanceof Element ? node.closest<HTMLElement>(typeSelector) : null

  function crossesGap(event: PointerEvent) {
    if (!target) return false
    const anchor = target.getBoundingClientRect()
    const box = tooltip.getBoundingClientRect()
    const [above, below] = box.top >= anchor.top ? [anchor, box] : [box, anchor]
    return (
      event.clientY >= above.bottom &&
      event.clientY <= below.top &&
      event.clientX >= Math.min(anchor.left, box.left) &&
      event.clientX <= Math.max(anchor.right, box.right)
    )
  }
  const inTooltip = (node: EventTarget | null) => node instanceof Node && tooltip.contains(node)
  const overTooltip = () => tooltip.matches(":hover")
  const pointAt = (event: PointerEvent) => {
    if (selecting || inTooltip(event.target) || crossesGap(event)) return
    const element = typed(event.target)
    if (element) show(element)
    else if (target && target !== root.activeElement) hide()
  }
  root.addEventListener(
    "click",
    (event) => {
      const element = typed(event.target)
      if (element) show(element)
    },
    { signal },
  )
  root.defaultView!.addEventListener("resize", place, { signal })
  root.addEventListener("pointerover", pointAt, { signal })
  root.addEventListener("pointermove", pointAt, { signal })
  root.addEventListener(
    "pointerout",
    (event) => {
      if (!event.relatedTarget && !selecting && target !== root.activeElement) hide()
    },
    { signal },
  )
  root.addEventListener(
    "pointerdown",
    (event) => {
      if (inTooltip(event.target)) selecting = true
      else if (typed(event.target) !== target) hide()
    },
    { signal },
  )
  root.addEventListener(
    "pointerup",
    () => {
      selecting = false
    },
    { signal },
  )
  root.addEventListener(
    "pointercancel",
    () => {
      selecting = false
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
      if (target && event.target === target && !selecting && !overTooltip()) hide()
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
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        if (!event.repeat) show(element)
        return
      }
      if (
        element === target &&
        tooltip.scrollHeight > tooltip.clientHeight &&
        (event.key === "PageDown" || event.key === "PageUp")
      ) {
        event.preventDefault()
        tooltip.scrollTop += (event.key === "PageDown" ? 1 : -1) * tooltip.clientHeight
        return
      }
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
    (event) => {
      if (inTooltip(event.target)) return
      if (target && (target === root.activeElement || target.matches(":hover") || overTooltip()))
        place()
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
