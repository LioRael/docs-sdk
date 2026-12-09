import type { outlineTitle } from "./outline-title.ts"

export function mountOutlineDock(
  details: HTMLDetailsElement,
  article: HTMLElement,
  toggle: (animate: boolean) => void,
  signal: AbortSignal,
  animateTitle: typeof outlineTitle,
) {
  const layout = article.parentElement
  const header = document.querySelector("body > .bar")
  const summary = details.querySelector("summary")
  const label = details.querySelector<HTMLElement>("[data-docs-compact-outline-label]")
  const panel = details.querySelector("nav")
  if (!layout || !header || !summary || !label || !panel) return
  const root = document.documentElement
  const mobile = getComputedStyle(root).getPropertyValue("--islands-mobile-breakpoint").trim()
  const viewport = matchMedia(`(width <= ${mobile || "760px"})`)
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const trigger = document.createElement("button")
  const caption = document.createElement("span")
  const title = document.createElement("span")
  const text = document.createElement("span")
  const motion = animateTitle(text)
  let previousTop = article.scrollTop
  let docked = false

  trigger.type = "button"
  trigger.hidden = true
  trigger.className = "islands-header-outline"
  trigger.setAttribute("data-docs-header-outline", "")
  trigger.setAttribute("aria-controls", panel.id)
  caption.textContent = summary.dataset.docsOutlineLabel ?? label.textContent
  title.className = "islands-outline-title"
  title.append(text)
  trigger.append(caption, title)
  header.prepend(trigger)

  function syncTitle() {
    const top = article.scrollTop
    motion.update(label!.textContent ?? "", top >= previousTop ? 1 : -1, docked && !reduced.matches)
    previousTop = top
  }

  function sync() {
    const top = article.scrollTop
    const gap = parseFloat(getComputedStyle(layout!).rowGap) || 0
    const threshold = details.offsetHeight + gap + 6
    const next =
      viewport.matches &&
      (docked
        ? top > 1
        : !details.open &&
          top >= threshold &&
          article.scrollHeight - article.clientHeight > threshold)
    if (next === docked) return
    const focused = document.activeElement
    const before = article.getBoundingClientRect().top
    docked = next
    trigger.hidden = !docked
    details.toggleAttribute("data-docs-outline-docked", docked)
    if (docked) {
      article.scrollTop = top + article.getBoundingClientRect().top - before
      if (summary!.contains(focused)) trigger.focus({ preventScroll: true })
    } else if (focused === trigger && viewport.matches) summary!.focus({ preventScroll: true })
    syncTitle()
  }

  const changes = new MutationObserver(() => {
    trigger.setAttribute("aria-expanded", String(summary.getAttribute("aria-expanded") === "true"))
    syncTitle()
  })
  changes.observe(summary, { attributes: true, attributeFilter: ["aria-expanded"] })
  changes.observe(label, { childList: true, subtree: true, characterData: true })
  trigger.addEventListener(
    "click",
    (event) => {
      const keyboard = event.detail === 0
      const opening = summary.getAttribute("aria-expanded") !== "true"
      toggle(!keyboard)
      if (opening && keyboard)
        panel.querySelector<HTMLElement>("a[href]:not([inert])")?.focus({ preventScroll: true })
    },
    { signal },
  )
  trigger.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || summary.getAttribute("aria-expanded") !== "true") return
      event.preventDefault()
      toggle(false)
    },
    { signal },
  )
  trigger.setAttribute("aria-expanded", "false")
  article.addEventListener("scroll", sync, { passive: true, signal })
  viewport.addEventListener("change", sync, { signal })
  reduced.addEventListener("change", () => motion.settle(), { signal })
  signal.addEventListener(
    "abort",
    () => {
      changes.disconnect()
      motion.settle()
      trigger.remove()
      details.removeAttribute("data-docs-outline-docked")
    },
    { once: true },
  )
  syncTitle()
  sync()
}
