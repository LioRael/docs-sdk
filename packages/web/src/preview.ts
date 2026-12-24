export const previewIconPaths = {
  viewport: "M6 2h12v20H6z M10 19h4",
  appearance: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18v18",
  fullscreen: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5",
  props: "M4 7h16M4 17h16M8 4v6m8 4v6",
  trace: "M3 12h4l3-6 4 12 3-6h4",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6",
} as const

export function exampleSizeMotion(host: HTMLElement) {
  const frame = host.closest<HTMLElement>("[data-docs-example-frame]")
  const motion = matchMedia("(prefers-reduced-motion: reduce)")
  let pending = 0
  let size: Animation | undefined
  let reveal: Animation | undefined

  function clearSize() {
    size?.cancel()
    size = undefined
    frame?.removeAttribute("data-docs-example-resizing")
  }

  function stop() {
    cancelAnimationFrame(pending)
    pending = 0
    clearSize()
    reveal?.cancel()
    reveal = undefined
  }

  function onMotionChange() {
    if (motion.matches) stop()
  }

  function beforeChange(revealPanel = false) {
    if (!frame || motion.matches) return
    cancelAnimationFrame(pending)
    const previous = frame.getBoundingClientRect().height
    pending = requestAnimationFrame(() => {
      pending = 0
      // When interrupted, continue from the height currently on screen.
      const from = size ? frame.getBoundingClientRect().height : previous
      clearSize()
      if (!frame.isConnected || motion.matches) return
      const to = frame.getBoundingClientRect().height
      const easing =
        getComputedStyle(frame).getPropertyValue("--islands-ease-out").trim() || "ease-out"

      if (Math.abs(from - to) >= 1) {
        frame.setAttribute("data-docs-example-resizing", "")
        const animation = frame.animate([{ blockSize: `${from}px` }, { blockSize: `${to}px` }], {
          duration: to > from ? 210 : 190,
          easing,
          fill: "both",
        })
        size = animation
        animation.onfinish = () => {
          if (size === animation) clearSize()
        }
      }

      if (revealPanel) {
        reveal?.cancel()
        const pane = host.querySelector('.example-playground > [role="tabpanel"]:not([hidden])')
        reveal = pane?.animate(
          [
            { opacity: 0.48, transform: "translateY(3px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 200, easing },
        )
      }
    })
  }

  function onExampleClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest(".example-body")) beforeChange()
  }

  motion.addEventListener("change", onMotionChange)
  host.addEventListener("click", onExampleClick, true)

  return {
    beforeChange,
    dispose() {
      motion.removeEventListener("change", onMotionChange)
      host.removeEventListener("click", onExampleClick, true)
      stop()
    },
  }
}

// A shared draft must not make requests, activate custom elements or target the surrounding page.
export function inertPreview(html: string, install?: string, routes?: ReadonlySet<string>) {
  const fragment = document.createElement("template")
  fragment.innerHTML = html
  for (const element of fragment.content.querySelectorAll("*")) {
    const href = element.getAttribute("href")
    const route = href?.split("#", 1)[0]
    if (element.tagName === "A" && href && route && routes?.has(route)) {
      // Copy only an in-workspace destination. Even before activation, the link stays in this preview.
      const link = document.createElement("a")
      link.setAttribute("href", "#")
      link.dataset.tutorialRoute = route
      link.textContent = element.textContent
      element.replaceWith(link)
      continue
    }
    if (
      !/^(H[1-6]|P|STRONG|EM|DEL|PRE|CODE|UL|OL|LI|HR|BR|BLOCKQUOTE|TABLE|THEAD|TBODY|TD|TH|TR)$/.test(
        element.tagName,
      ) ||
      element.namespaceURI !== "http://www.w3.org/1999/xhtml"
    ) {
      element.replaceWith(element.textContent ?? "")
    } else {
      for (const name of element.getAttributeNames()) element.removeAttribute(name)
    }
  }
  for (const paragraph of fragment.content.querySelectorAll("p")) {
    if (paragraph.textContent !== install) continue
    const block = document.createElement("pre")
    block.textContent = install
    paragraph.replaceWith(block)
  }
  return fragment.innerHTML
}
