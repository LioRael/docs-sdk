export function mountSearchResultsMotion(dialog: HTMLElement) {
  const commandElement = dialog.querySelector<HTMLElement>('[data-slot="command"]')
  if (!commandElement) return
  const command = commandElement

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
    const from = motion ? panel.offsetHeight : target
    if (!from) return

    if (command.hasAttribute("data-loading") && !reduced.matches) {
      panel.style.blockSize = `${from}px`
      motion?.cancel()
      motion = undefined
      target = from
      return
    }

    // Measure the layout with its intrinsic size, including wrapped filters and insets.
    const previous = motion
    const time = previous?.currentTime
    previous?.cancel()
    panel.style.removeProperty("block-size")
    const height = panel.offsetHeight
    if (previous && height === target && time != null) {
      previous.play()
      previous.currentTime = time
      return
    }
    motion = undefined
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

  const filterBar = command.querySelector(".search-filters")
  const filterSize = filterBar && new ResizeObserver(schedule)
  if (filterBar && filterSize) filterSize.observe(filterBar)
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
    filterSize?.disconnect()
    changes.disconnect()
    cancelAnimationFrame(pending)
    motion?.cancel()
    panel.style.removeProperty("block-size")
  }
}
