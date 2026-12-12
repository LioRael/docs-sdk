// Viewport coordinates. The selection itself stays native, even while the ink is moving.
export type Box = { x: number; y: number; width: number; height: number }
const still: Box = { x: 0, y: 0, width: 0, height: 0 }
type Pose = { box: Box; speed: Box }

// The analytic critically damped response lets a new key interrupt a glide
// anywhere on its path without resetting the velocity or running a JS frame loop.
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

  return { element, current, place, reset, onLine: (box: Box) => target?.y === box.y }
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

/** Paint text fragments only. Element range boxes also cover margins, link icons and whole paragraphs. */
export function selectionLines(range: Range): Box[] | undefined {
  const start = textPoint(range.startContainer, range.startOffset)
  const end = textPoint(range.endContainer, range.endOffset)
  if (!start || !end) return
  const first = start.node
  const last = end.node
  const doc = first.ownerDocument
  const walker = doc.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT)
  walker.currentNode = first
  const piece = doc.createRange()
  const rows: Box[] = []
  // Let the browser paint large selections and selections across protected content.
  for (let count = 0; count < 96; count++) {
    const text = walker.currentNode as Text
    if (text.parentElement?.closest('[contenteditable="false"]')) return
    piece.setStart(text, text === first ? start.offset : 0)
    piece.setEnd(text, text === last ? end.offset : text.length)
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
    if (text === last) return rows.length ? rows : undefined
    if (!walker.nextNode()) return
  }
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
