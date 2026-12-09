export function mountSearchResultsMotion(dialog: HTMLElement) {
  const content = dialog.querySelector<HTMLElement>('[data-slot="command"]')
  const results = content?.querySelector<HTMLElement>('[data-slot="command-list"]')
  const status = content?.querySelector<HTMLElement>('[data-slot="command-empty"]')
  if (!content || !results || !status) return
  const command = content
  const list = results
  const empty = status

  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const compact = matchMedia("(max-width: 760px)")
  const frame = () => (compact.matches ? command : dialog)
  let panel = frame()
  let target = panel.offsetHeight
  let motion: Animation | undefined
  let pending = 0

  function resize() {
    pending = 0
    if (!dialog.hasAttribute("data-open") || dialog.hasAttribute("data-ending-style")) return
    const previous = motion
    const time = previous?.currentTime
    const from = previous ? panel.offsetHeight : target
    if (!from) return

    if (command.hasAttribute("data-loading")) {
      if (!reduced.matches) {
        panel.style.blockSize = `${from}px`
        motion?.cancel()
        motion = undefined
        target = from
      }
      return
    }

    previous?.cancel()
    motion = undefined

    // Measure the full list, including rows beyond the current scroll viewport.
    panel.style.setProperty("block-size", "auto", "important")
    const viewport = empty.offsetHeight ? empty : list
    const height = compact.matches
      ? Math.min(viewport.offsetTop + viewport.scrollHeight, dialog.clientHeight)
      : Math.min(
          Array.from(command.children).reduce(
            (sum, child) =>
              sum +
              (child === viewport ? viewport.scrollHeight : (child as HTMLElement).offsetHeight),
            0,
          ),
          Number.parseFloat(getComputedStyle(dialog).maxBlockSize),
        )
    panel.style.blockSize = `${height}px`
    if (height === target) {
      if (previous && time != null) {
        previous.play()
        previous.currentTime = time
        motion = previous
      }
      return
    }
    target = height
    if (reduced.matches || from === height) return

    const animation = panel.animate([{ blockSize: `${from}px` }, { blockSize: `${height}px` }], {
      duration: 300,
      easing: "cubic-bezier(0.2, 0.75, 0.25, 1)",
    })
    animation.currentTime = 0
    motion = animation
    animation.onfinish = () => {
      if (motion === animation) motion = undefined
    }
  }

  function schedule() {
    if (!pending) pending = requestAnimationFrame(resize)
  }

  function reset() {
    motion?.cancel()
    motion = undefined
    panel.style.removeProperty("block-size")
    panel = frame()
    target = panel.offsetHeight
    schedule()
  }

  const changes = new MutationObserver(schedule)
  changes.observe(command, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ["data-loading", "data-empty", "data-collapsed", "hidden"],
  })
  window.addEventListener("resize", reset)
  reduced.addEventListener("change", reset)
  compact.addEventListener("change", reset)
  schedule()
  return () => {
    window.removeEventListener("resize", reset)
    reduced.removeEventListener("change", reset)
    compact.removeEventListener("change", reset)
    changes.disconnect()
    cancelAnimationFrame(pending)
    motion?.cancel()
    panel.style.removeProperty("block-size")
  }
}
