import { mountHeadingMotion } from "./heading-motion.ts"

// Islands' presentation only. The editor's native DOM and selection never contain this icon.
export function mountEditingHeadingDecoration(article: HTMLElement, alignCaret?: () => void) {
  const doc = article.ownerDocument
  const win = doc.defaultView
  if (!win || !doc.documentElement.hasAttribute("data-docs-islands-theme")) return () => {}
  const icon = doc.createElement("span")
  icon.className = "docs-dev-heading-link-indicator"
  icon.setAttribute("aria-hidden", "true")
  icon.hidden = true
  doc.body.append(icon)
  const controller = new AbortController()
  const { signal } = controller
  const selector = "[data-docs-editor-heading-link]"
  let hover: Element | null = null
  let frame = 0

  function heading(node: Node | null): Element | null {
    const element = node instanceof Element ? node : node?.parentElement
    const candidate = element?.closest(selector)
    return candidate && article.contains(candidate) ? candidate : null
  }

  function draw() {
    frame = 0
    const selection = doc.getSelection()
    const active = hover ?? (selection?.isCollapsed ? heading(selection.anchorNode) : null)
    if (!active?.isConnected || !article.contains(active)) {
      icon.hidden = true
      return
    }
    const walker = doc.createTreeWalker(active, 4 /* SHOW_TEXT */)
    let tail: Node | undefined
    for (let next = walker.nextNode(); next; next = walker.nextNode())
      if (next.textContent?.trimEnd()) tail = next
    const end = tail?.textContent?.trimEnd().length ?? 0
    if (!tail || !end) {
      icon.hidden = true
      return
    }
    const range = doc.createRange()
    range.setStart(tail, end - 1)
    range.setEnd(tail, end)
    const rect = range.getBoundingClientRect()
    const style = getComputedStyle(active)
    const size = Math.min(18, Math.max(14, parseFloat(style.fontSize) * 0.75))
    const gap = 5
    const rtl = style.direction === "rtl"
    if (!rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight) {
      icon.hidden = true
      return
    }
    icon.style.setProperty("--docs-editor-link-size", size + "px")
    icon.style.left = (rtl ? rect.left - gap - size : rect.right + gap) + "px"
    icon.style.top = rect.top + (rect.height - size) / 2 + "px"
    icon.hidden = false
  }

  function adorn() {
    if (!frame) frame = win?.requestAnimationFrame(draw) ?? 0
  }

  mountHeadingMotion(article, signal, () => {
    adorn()
    alignCaret?.()
  })

  article.addEventListener(
    "pointerover",
    (event) => {
      hover = heading(event.target instanceof Node ? event.target : null)
      adorn()
    },
    { signal },
  )
  article.addEventListener(
    "pointerout",
    (event) => {
      hover = heading(event.relatedTarget instanceof Node ? event.relatedTarget : null)
      adorn()
    },
    { signal },
  )
  article.addEventListener("input", adorn, { signal })
  doc.addEventListener("selectionchange", adorn, { signal })
  doc.addEventListener("scroll", adorn, { signal, capture: true, passive: true })
  win.addEventListener("resize", adorn, { signal, passive: true })

  return () => {
    controller.abort()
    if (frame) win.cancelAnimationFrame(frame)
    icon.remove()
  }
}
