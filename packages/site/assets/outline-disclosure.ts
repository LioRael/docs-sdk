import { isPrimaryNavigation } from "@docs-sdk-dev/web/anchor-navigation"

export function mountOutlineDisclosure(details: HTMLDetailsElement, signal: AbortSignal) {
  const summary = details.querySelector<HTMLElement>(":scope > summary")
  const panel = details.querySelector<HTMLElement>(":scope > nav")
  const layout = details.closest<HTMLElement>("[data-docs-layout]")
  if (!summary || !panel || !layout) return
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")
  let expanded = details.open
  let animation: Animation | undefined

  const updateLimit = () => {
    panel.style.setProperty(
      "--islands-outline-panel-limit",
      `${Math.max(0, (layout.clientHeight - summary.offsetHeight) * 0.4)}px`,
    )
  }

  const settle = () => {
    details.open = expanded
    panel.inert = false
    panel.removeAttribute("data-animating")
  }

  const frame = (open: boolean): Keyframe => {
    const style = open ? getComputedStyle(panel) : undefined
    return {
      height: `${open ? panel.getBoundingClientRect().height : 0}px`,
      opacity: style?.opacity ?? "0",
      paddingBlockStart: style?.paddingBlockStart ?? "0px",
      paddingBlockEnd: style?.paddingBlockEnd ?? "0px",
    }
  }

  const setExpanded = (next: boolean, animate: boolean) => {
    const from = frame(details.open)
    expanded = next
    animation?.cancel()
    animation = undefined
    summary.setAttribute("aria-expanded", String(expanded))
    if (!animate || reducedMotion.matches) {
      settle()
      return
    }

    details.open = true
    updateLimit()
    panel.inert = !expanded
    panel.setAttribute("data-animating", "")
    const easing = expanded
      ? getComputedStyle(panel).getPropertyValue("--islands-ease-out").trim() || "ease-out"
      : "ease-in-out"
    const motion = panel.animate([from, frame(expanded)], {
      duration: 200,
      easing,
      fill: "both",
    })
    animation = motion
    motion.onfinish = () => {
      if (motion !== animation) return
      animation = undefined
      settle()
      motion.cancel()
    }
  }

  details.setAttribute("data-outline-enhanced", "")
  summary.setAttribute("aria-expanded", String(expanded))
  const resize = new ResizeObserver(updateLimit)
  resize.observe(layout)
  summary.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || !isPrimaryNavigation(event)) return
      event.preventDefault()
      setExpanded(!expanded, event.detail !== 0)
    },
    { signal },
  )
  panel.addEventListener(
    "click",
    (event) => {
      if (
        expanded &&
        isPrimaryNavigation(event) &&
        event.target instanceof Element &&
        event.target.closest("a[href]")
      )
        setExpanded(false, true)
    },
    { signal },
  )
  details.addEventListener(
    "keydown",
    (event) => {
      if (!expanded || event.key !== "Escape" || event.defaultPrevented) return
      event.preventDefault()
      setExpanded(false, false)
      const trigger = document.querySelector<HTMLElement>(
        "[data-docs-header-outline]:not([hidden])",
      )
      ;(trigger ?? summary).focus({ preventScroll: true })
    },
    { signal },
  )
  reducedMotion.addEventListener(
    "change",
    () => {
      if (reducedMotion.matches && animation) setExpanded(expanded, false)
    },
    { signal },
  )
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect()
      animation?.cancel()
      settle()
      panel.style.removeProperty("--islands-outline-panel-limit")
      summary.removeAttribute("aria-expanded")
      details.removeAttribute("data-outline-enhanced")
    },
    { once: true },
  )
  return (animate: boolean) => setExpanded(!expanded, animate)
}
