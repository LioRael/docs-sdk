// Viewport coordinates. The selection itself stays native, even while the ink is moving.
export type Box = { x: number; y: number; width: number; height: number }
const still: Box = { x: 0, y: 0, width: 0, height: 0 }
type Pose = { box: Box; speed: Box }

// Sample a critically damped trajectory while preserving its incoming velocity.
function sample(start: Pose, goal: Box, period: number, ms: number): Pose {
  const rate = (2 * Math.PI) / period
  const decay = Math.exp(-rate * ms)
  const box = { ...goal }
  const speed = { ...still }
  for (const key of ["x", "y", "width", "height"] as const) {
    const gap = start.box[key] - goal[key]
    const velocity = start.speed[key]
    const drift = (velocity + rate * gap) * ms
    box[key] += (gap + drift) * decay
    speed[key] = (velocity - rate * drift) * decay
  }
  return { box, speed }
}

export function movingBox(element: HTMLElement, period: number) {
  let target: Box | undefined
  let flight: { animation: Animation; start: Pose } | undefined

  function current(): Pose | undefined {
    if (!target) return
    if (!flight || flight.animation.playState === "finished") return { box: target, speed: still }
    return sample(flight.start, target, period, Number(flight.animation.currentTime ?? 0))
  }

  function reset() {
    flight?.animation.cancel()
    flight = undefined
    target = undefined
  }

  function place(box: Box, immediate: boolean, origin?: Pose) {
    const prior = target
    if (
      (!immediate || !flight || flight.animation.playState === "finished") &&
      prior?.x === box.x &&
      prior.y === box.y &&
      prior.width === box.width &&
      prior.height === box.height
    )
      return

    const start = !immediate && (current() ?? origin)
    reset()
    target = box
    // Give the compositor the entire path in one update. No measurements or
    // changes to layout are needed while the spring runs.
    const transform = (at: Box) =>
      "translate3d(" +
      at.x +
      "px," +
      at.y +
      "px,0) scale(" +
      Math.max(0, at.width / box.width) +
      "," +
      Math.max(0, at.height / box.height) +
      ")"
    if (prior?.width !== box.width) element.style.width = box.width + "px"
    if (prior?.height !== box.height) element.style.height = box.height + "px"
    element.style.transform = transform(box)
    if (!start) return

    const duration = period * 1.75
    // Sample closely at takeoff, more sparsely as the spring approaches rest.
    const frames = Array.from({ length: 19 }, (_, i) => {
      const offset = (i / 18) ** 2
      const at = i === 18 ? box : sample(start, box, period, duration * offset).box
      return { offset, transform: transform(at) }
    })
    flight = { animation: element.animate(frames, { duration }), start }
  }

  return {
    element,
    current,
    place,
    reset,
    onLine: (box: Box) => target?.y === box.y,
  }
}

export function movingCaret(element: HTMLElement, period: number) {
  let target: Box | undefined
  let pose: Pose | undefined
  let time = 0
  let moving = false
  let baseHeight = 0

  function paint(box: Box, height: number) {
    if (baseHeight !== height) {
      baseHeight = height
      element.style.height = height + "px"
    }
    element.style.transform = `translate3d(${box.x}px,${box.y}px,0) scaleY(${box.height / height})`
  }

  function advance(now: number) {
    if (!moving || !target || !pose) return
    pose = sample(pose, target, period, Math.max(0, now - time))
    time = now
    const next = target
    const { box, speed } = pose
    moving = (["x", "y", "height"] as const).some(
      (axis) => Math.abs(box[axis] - next[axis]) > 0.08 || Math.abs(speed[axis]) > 0.005,
    )
    if (!moving) pose = { box: target, speed: still }
  }

  function step(now: number) {
    if (!moving || !target || !pose) return
    advance(now)
    paint(pose.box, target.height)
  }

  function place(box: Box, immediate: boolean, now: number, changedAt: number) {
    const unchanged = target?.x === box.x && target.y === box.y && target.height === box.height
    if (immediate || !target) {
      if (unchanged && !moving) return
      target = box
      pose = { box, speed: still }
      time = now
      moving = false
      paint(box, box.height)
      return
    }

    if (unchanged) return step(now)

    // Carry the pose and velocity through the event that changed the target,
    // then use the time already available before this frame is painted.
    const retargetAt = Math.min(now, Math.max(time, changedAt))
    advance(retargetAt)
    target = box
    time = retargetAt
    moving = true
    step(now)
  }

  return {
    moving: () => moving,
    place,
    step,
    reset() {
      moving = false
      target = pose = undefined
    },
  }
}

// Browser selection endpoints at a paragraph boundary may point to the
// paragraph itself. Resolve the adjacent text without rewriting the Selection.
export function textPoint(node: Node, offset: number) {
  if (node instanceof Text) return { node, offset }
  const next = node.childNodes.item(offset)
  let edge: Node | null = next ?? node.lastChild
  while (edge && !(edge instanceof Text)) edge = next ? edge.firstChild : edge.lastChild
  if (edge instanceof Text) return { node: edge, offset: next ? 0 : edge.length }
}

// Use the browser's actual focus end, including a backwards selection. A
// just-created paragraph may contain only the browser's placeholder BR.
export function caretBox(doc: Document, node: Node, offset: number): Box | undefined {
  const point = doc.createRange()
  point.setStart(node, offset)
  point.collapse(true)
  let rect = point.getBoundingClientRect()
  if (!rect.height && node instanceof Element) {
    const br = node.childNodes.item(offset)
    const stop = node.childNodes.item(offset - 1)
    if (stop instanceof HTMLElement && stop.hasAttribute("data-docs-editor-stop")) {
      const bounds = stop.getBoundingClientRect()
      if (bounds.height)
        return { x: bounds.left - 1, y: bounds.top, width: 2, height: bounds.height }
    }
    const edge = textPoint(node, offset)
    if (br instanceof HTMLBRElement) point.selectNode(br)
    else if (edge) {
      point.setStart(edge.node, edge.offset)
      point.collapse(true)
    }
    rect = point.getBoundingClientRect()
  }
  if (!rect.height || rect.width > 2) return
  return { x: rect.x - 1, y: rect.y, width: 2, height: rect.height }
}

/** Paint text fragments only. Element range boxes also cover margins, link icons and whole paragraphs. */
export function selectionLines(range: Range): Box[] | undefined {
  const { startContainer, startOffset, endContainer, endOffset, commonAncestorContainer } = range
  const doc = startContainer.ownerDocument!
  // A boundary can be an empty paragraph or a BR. Walk only the text or
  // protected elements the native range actually intersects.
  const walker = doc.createTreeWalker(
    commonAncestorContainer,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) => {
      if (!range.intersectsNode(node)) return NodeFilter.FILTER_REJECT
      if (node instanceof HTMLElement && node.hasAttribute("data-docs-editor-layout-control"))
        return NodeFilter.FILTER_REJECT
      return node instanceof Text ||
        (node instanceof Element && node.matches('[contenteditable="false"]'))
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_SKIP
    },
  )
  const piece = doc.createRange()
  const rows: Box[] = []
  let text: Node | null =
    commonAncestorContainer instanceof Text ? commonAncestorContainer : walker.nextNode()
  for (let count = 0; text && count < 96; count++, text = walker.nextNode()) {
    if (!(text instanceof Text) || text.parentElement?.closest('[contenteditable="false"]')) return
    piece.setStart(text, text === startContainer ? startOffset : 0)
    piece.setEnd(text, text === endContainer ? endOffset : text.length)
    for (const rect of piece.getClientRects()) {
      if (rect.width <= 0 || rect.height <= 0) continue
      const row = rows.at(-1)
      // Bridge inline code padding, while keeping separate runs of bidi text distinct.
      const gap = rect.height / 3
      if (
        row &&
        Math.abs(rect.y + rect.height / 2 - row.y - row.height / 2) <
          Math.min(rect.height, row.height) / 2 &&
        rect.left <= row.x + row.width + gap &&
        rect.right >= row.x - gap
      ) {
        const x = Math.min(row.x, rect.x)
        const y = Math.min(row.y, rect.y)
        row.width = Math.max(row.x + row.width, rect.right) - x
        row.height = Math.max(row.y + row.height, rect.bottom) - y
        row.x = x
        row.y = y
      } else {
        if (rows.length >= 32) return
        rows.push({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })
      }
    }
    if (text === endContainer) return rows.length ? rows : undefined
  }
  return !text && rows.length ? rows : undefined
}

export function selectionInk(layer: HTMLElement) {
  const rows: ReturnType<typeof movingBox>[] = []
  let fade: Animation | undefined
  function clear() {
    fade?.cancel()
    fade = undefined
    for (const row of rows) {
      row.reset()
      row.element.remove()
    }
    rows.length = 0
  }
  function paint(boxes: Box[], immediate: boolean) {
    // Scrolling a selection does not change the lines in document space.
    // Only sample the running springs when the selection changes rows.
    const same = boxes.length === rows.length && boxes.every((box, i) => rows[i]!.onLine(box))
    const previous = same || immediate ? [] : rows.map((row) => row.current()!)
    if (!rows.length && !immediate)
      fade = layer.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 160,
        easing: "cubic-bezier(0.33,1,0.68,1)",
      })
    if (immediate) fade?.cancel()
    while (rows.length > boxes.length) {
      const row = rows.pop()!
      row.reset()
      row.element.remove()
    }
    boxes.forEach((box, i) => {
      let row = rows[i]
      if (!row) {
        const line = layer.ownerDocument.createElement("div")
        layer.append(line)
        row = movingBox(line, 120)
        rows.push(row)
      }
      // A shifted selection can cover different lines with the same count.
      // Start at the nearest drawn line, including mixed text heights.
      if (previous.length && !row.onLine(box)) {
        const middle = box.y + box.height / 2
        const distance = (pose: Pose) => Math.abs(pose.box.y + pose.box.height / 2 - middle)
        const nearest = previous.reduce((a, b) => (distance(a) <= distance(b) ? a : b))
        row.reset()
        row.place(box, false, nearest)
      } else row.place(box, immediate)
    })
  }
  return { clear, paint }
}
