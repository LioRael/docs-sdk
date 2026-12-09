type Point = { x: number; y: number }

export function imageZoomGestures(
  image: HTMLImageElement,
  stage: HTMLElement,
  backdrop: HTMLElement,
  dismiss: () => void,
  navigate: (direction: number) => boolean,
  motionAllowed: () => boolean,
) {
  const pointers = new Map<number, Point>()
  let scale = 1
  let offset = { x: 0, y: 0 }
  let start: Point | undefined
  let pull = 0
  let tap: (Point & { at: number }) | undefined
  let pointerKind = "mouse"
  let rebound: Animation[] = []

  function cancelRebound() {
    for (const animation of rebound) animation.cancel()
    rebound = []
  }

  function paint() {
    image.style.transform = `translate(${offset.x}px, ${offset.y + pull}px) scale(${scale})`
    backdrop.style.opacity = String(1 - Math.min(0.65, pull / 280))
    image.toggleAttribute("data-zoomed", scale > 1)
  }

  function constrain() {
    const x = Math.max(0, (image.offsetWidth * scale - stage.clientWidth) / 2)
    const y = Math.max(0, (image.offsetHeight * scale - stage.clientHeight) / 2)
    offset = { x: Math.max(-x, Math.min(x, offset.x)), y: Math.max(-y, Math.min(y, offset.y)) }
  }

  function zoom(next: number, point?: Point, previous = point) {
    next = Math.max(1, Math.min(4, next))
    if (point && previous) {
      const rect = stage.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      offset = {
        x: point.x - x - ((previous.x - x - offset.x) * next) / scale,
        y: point.y - y - ((previous.y - y - offset.y) * next) / scale,
      }
    }
    scale = next
    pull = 0
    constrain()
    paint()
  }

  function pan(x: number, y: number) {
    offset = { x: offset.x + x, y: offset.y + y }
    constrain()
    paint()
  }

  function toggle(point: Point) {
    zoom(scale > 1 ? 1 : 2.5, point)
  }

  const pointOf = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY })
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
  const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

  image.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || pointers.size >= 2) return
    cancelRebound()
    pointerKind = event.pointerType
    const point = pointOf(event)
    start = pointers.size === 0 ? point : undefined
    pointers.set(event.pointerId, point)
    image.setPointerCapture(event.pointerId)
  })
  image.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    const point = pointOf(event)
    const other = Array.from(pointers).find(([id]) => id !== event.pointerId)?.[1]
    pointers.set(event.pointerId, point)
    if (other) {
      const before = distance(previous, other)
      if (before > 0)
        zoom(
          (scale * distance(point, other)) / before,
          midpoint(point, other),
          midpoint(previous, other),
        )
    } else if (scale > 1) {
      pan(point.x - previous.x, point.y - previous.y)
    } else if (event.pointerType !== "mouse" && start) {
      const x = point.x - start.x
      const y = point.y - start.y
      pull = y > Math.abs(x) ? y * 0.75 : 0
      paint()
    }
  })

  const finish = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId) || pointers.size) return
    const origin = start
    start = undefined
    const point = pointOf(event)
    if (event.type === "pointerup") {
      if (pull > 72) {
        dismiss()
        return
      }
      if (event.pointerType !== "mouse" && origin) {
        const x = point.x - origin.x
        const y = point.y - origin.y
        if (scale === 1 && Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.4) {
          navigate(Math.sign(-x))
        } else if (distance(origin, point) < 10) {
          const at = performance.now()
          if (tap && at - tap.at < 300 && distance(tap, point) < 28) {
            toggle(point)
            tap = undefined
          } else tap = { ...point, at }
        }
      }
    }
    const displaced = pull > 0 && motionAllowed()
    const imageFrom = image.style.transform
    const backdropFrom = backdrop.style.opacity
    pull = 0
    paint()
    if (displaced) {
      const timing = { duration: 170, easing: "cubic-bezier(0.22, 0.68, 0.26, 1)" }
      rebound = [
        image.animate([{ transform: imageFrom }, { transform: image.style.transform }], timing),
        backdrop.animate([{ opacity: backdropFrom }, { opacity: 1 }], timing),
      ]
    }
  }
  image.addEventListener("pointerup", finish)
  image.addEventListener("pointercancel", finish)
  image.addEventListener("lostpointercapture", finish)
  image.addEventListener("dblclick", (event) => {
    if (pointerKind === "mouse") toggle(pointOf(event))
  })
  stage.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        zoom(scale * Math.exp(-event.deltaY * 0.01), pointOf(event))
      } else if (scale > 1) {
        event.preventDefault()
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1
        pan(-event.deltaX * unit, -event.deltaY * unit)
      }
    },
    { passive: false },
  )

  return {
    zoomBy: (factor: number) => zoom(scale * factor),
    reset: () => {
      cancelRebound()
      pointers.clear()
      start = tap = undefined
      scale = 1
      offset = { x: 0, y: 0 }
      pull = 0
      paint()
    },
    resize: () => {
      constrain()
      paint()
    },
    arrow: (x: number, y: number) => {
      if (scale <= 1) return false
      pan(x, y)
      return true
    },
  }
}
