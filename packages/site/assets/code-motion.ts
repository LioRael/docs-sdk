const tokens = "[data-docs-token], [data-docs-motion-token], span[style*='--docs-token-light']"
const easing = "cubic-bezier(0.23, 1, 0.32, 1)"
export const codeTokenEnter = { duration: 240, delay: 55, easing, fill: "backwards" } as const
export const codeTokenExit = { duration: 145, easing }
const move = { duration: 280, easing: "cubic-bezier(0.77, 0, 0.175, 1)" }
const installationToken = "[data-docs-install-motion-word]"

type Token = { element: HTMLElement; text: string; rect: DOMRect; color: string }
type Row = { text: string; tokens: Token[] }

export function snapshotCode(code: Element) {
  const viewport = code.closest("pre") ?? code
  const bounds = viewport.getBoundingClientRect()
  const scroll = [viewport.scrollLeft, viewport.scrollTop] as const
  const words = code.querySelectorAll<HTMLElement>(installationToken)
  if (words.length) {
    const tokens = Array.from(words, (element) => ({
      element,
      text: element.textContent ?? "",
      rect: element.getBoundingClientRect(),
      color: getComputedStyle(element.querySelector("[data-docs-token], span[style]") ?? element)
        .color,
    }))
    return { rows: [{ text: code.textContent ?? "", tokens }], bounds, scroll }
  }
  // Portable fenced code can render without syntax spans in the React Site.
  if (!code.childElementCount) {
    const text = code.textContent ?? ""
    const parts = text.match(/\s+|[\p{L}\p{N}_$]+|[^\s]/gu) ?? []
    if (parts.length <= 2000) {
      const content = document.createDocumentFragment()
      for (const part of parts) {
        if (!part.trim()) content.append(part)
        else {
          const token = document.createElement("span")
          token.setAttribute("data-docs-motion-token", "")
          token.textContent = part
          content.append(token)
        }
      }
      code.replaceChildren(content)
    }
  }
  const rows: Row[] = (code.textContent ?? "").split("\n").map((text) => ({ text, tokens: [] }))
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
  let row = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? ""
    const element = node.parentElement
    if (element?.matches(tokens) && text.trim() && !text.includes("\n")) {
      const rect = element.getBoundingClientRect()
      rows[row]?.tokens.push({
        element,
        text,
        rect,
        color: getComputedStyle(element).color,
      })
    }
    row += text.split("\n").length - 1
  }
  return { rows, bounds, scroll }
}

// Ordered matches keep inserted lines from making every subsequent row look like a replacement.
function matches(before: readonly string[], after: readonly string[]) {
  const stride = after.length + 1
  if ((before.length + 1) * stride > 65_536) return
  const lengths = new Uint16Array((before.length + 1) * stride)
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--) {
      const cell = i * stride + j
      lengths[cell] =
        before[i] === after[j]
          ? 1 + lengths[cell + stride + 1]!
          : Math.max(lengths[cell + stride]!, lengths[cell + 1]!)
    }
  const pairs: [number, number][] = []
  let i = 0
  let j = 0
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) pairs.push([i++, j++])
    else if (lengths[(i + 1) * stride + j]! >= lengths[i * stride + j + 1]!) i++
    else j++
  }
  return pairs
}

type Animate = (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => Animation

export function playCode(
  code: Element,
  before: ReturnType<typeof snapshotCode>,
  animate: Animate,
  signal: AbortSignal,
  installation?: { frame: HTMLElement; direction: number },
) {
  const viewport = (code.closest("pre") ?? code) as HTMLElement
  const frame =
    installation?.frame ?? viewport.closest<HTMLElement>("[data-docs-code-frame]") ?? viewport
  viewport.scrollTo({ left: before.scroll[0], top: before.scroll[1], behavior: "instant" })
  const { rows: snapshot, bounds } = snapshotCode(code)
  const rows = snapshot.filter(({ text }) => text.trim())
  const previousRows = before.rows.filter(({ text }) => text.trim())
  const anchors = matches(
    previousRows.map(({ text }) => text),
    rows.map(({ text }) => text),
  )
  if (!anchors || !rows.some((row) => row.tokens.length)) {
    animate(code, [{ opacity: 0.62 }, { opacity: 1 }], codeTokenEnter)
    return
  }
  const frameBounds = frame.getBoundingClientRect()
  const layer = document.createElement("span")
  layer.setAttribute("aria-hidden", "true")
  layer.setAttribute("data-docs-token-motion-layer", "")
  layer.inert = true
  Object.assign(layer.style, {
    position: "absolute",
    top: bounds.top - frameBounds.top - frame.clientTop + frame.scrollTop + "px",
    left: bounds.left - frameBounds.left - frame.clientLeft + frame.scrollLeft + "px",
    width: bounds.width + "px",
    height: bounds.height + "px",
    overflow: "clip",
    pointerEvents: "none",
  })
  const font = getComputedStyle(viewport).font
  const previousBounds = before.bounds
  const localAnimations: Animation[] = []
  function visible(rect: DOMRect) {
    return (
      rect.right > bounds.left &&
      rect.left < bounds.right &&
      rect.bottom > Math.max(bounds.top, 0) &&
      rect.top < Math.min(bounds.bottom, innerHeight)
    )
  }
  function clone(token: Token, x: number, y: number) {
    const copy = document.createElement("span")
    copy.textContent = token.text
    Object.assign(copy.style, {
      position: "absolute",
      left: x + "px",
      top: y + "px",
      color: token.color,
      font,
      lineHeight: token.rect.height + "px",
      whiteSpace: "pre",
    })
    layer.append(copy)
    return copy
  }
  function play(node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = animate(node, frames, options)
    localAnimations.push(animation)
    return animation
  }
  const stable = new Set(anchors.map(([, index]) => index))
  const stableRects = rows.flatMap((row, index) =>
    stable.has(index) ? row.tokens.map(({ rect }) => rect) : [],
  )

  function change(previous: readonly Token[], next: readonly Token[]) {
    const shared =
      matches(
        previous.map(({ text }) => text),
        next.map(({ text }) => text),
      ) ?? []
    const oldMatched = new Set(shared.map(([index]) => index))
    const nextMatched = new Set(shared.map(([, index]) => index))
    const baseline = next[0]?.rect.top
    for (const [old, index] of shared) {
      const token = next[index]!
      const x = previous[old]!.rect.left - previousBounds.left
      const delta = token.rect.left - bounds.left - x
      if (!visible(token.rect) || Math.abs(delta) < 1) continue
      const copy = clone(token, x, token.rect.top - bounds.top)
      const motion = play(copy, [{ translate: "0 0" }, { translate: `${delta}px 0` }], move)
      play(token.element, [{ opacity: 0 }, { opacity: 0 }], move)
      void motion.finished.then(
        () => copy.remove(),
        () => copy.remove(),
      )
    }
    previous.forEach((token, index) => {
      if (oldMatched.has(index)) return
      const x = token.rect.left - previousBounds.left
      const y = baseline === undefined ? token.rect.top - previousBounds.top : baseline - bounds.top
      const ghost = new DOMRect(
        bounds.left + x,
        bounds.top + y,
        token.rect.width,
        token.rect.height,
      )
      if (
        !visible(ghost) ||
        stableRects.some(
          (rect) =>
            rect.left < ghost.right &&
            rect.right > ghost.left &&
            rect.top < ghost.bottom &&
            rect.bottom > ghost.top,
        )
      )
        return
      const copy = clone(token, x, y)
      const motion = play(
        copy,
        [
          { opacity: 0.9, translate: "0 0" },
          { opacity: 0, translate: `${installation ? -8 * installation.direction : -4}px 0` },
        ],
        codeTokenExit,
      )
      void motion.finished.then(
        () => copy.remove(),
        () => copy.remove(),
      )
    })
    next.forEach((token, index) => {
      if (!nextMatched.has(index) && visible(token.rect)) {
        const frames = installation
          ? [
              { opacity: 0, translate: `${8 * installation.direction}px 0` },
              { opacity: 1, translate: "0 0" },
            ]
          : [{ opacity: 0 }, { opacity: 1 }]
        play(token.element, frames, codeTokenEnter)
      }
    })
  }

  function changeRows(previous: Row[], next: Row[]) {
    const lead = (row: Row) => row.text.trimStart().match(/^[\w$]+|^\S/)?.[0] ?? ""
    const paired = matches(previous.map(lead), next.map(lead)) ?? []
    const oldMatched = new Set(paired.map(([index]) => index))
    const nextMatched = new Set(paired.map(([, index]) => index))
    for (const [old, index] of paired) change(previous[old]!.tokens, next[index]!.tokens)
    previous.forEach(({ tokens }, index) => {
      if (!oldMatched.has(index)) change(tokens, [])
    })
    next.forEach(({ tokens }, index) => {
      if (!nextMatched.has(index)) change([], tokens)
    })
  }

  if (installation) change(previousRows[0]?.tokens ?? [], rows[0]?.tokens ?? [])
  else {
    let oldIndex = 0
    let nextIndex = 0
    for (const [oldAnchor, nextAnchor] of [
      ...anchors,
      [previousRows.length, rows.length] as const,
    ]) {
      changeRows(previousRows.slice(oldIndex, oldAnchor), rows.slice(nextIndex, nextAnchor))
      oldIndex = oldAnchor + 1
      nextIndex = nextAnchor + 1
    }
  }
  if (!layer.childNodes.length) return
  const position = frame.style.position
  const positionFrame = getComputedStyle(frame).position === "static"
  if (positionFrame) frame.style.position = "relative"
  frame.append(layer)
  const lifetime = new AbortController()
  const left = viewport.scrollLeft
  const top = viewport.scrollTop
  viewport.addEventListener(
    "scroll",
    () => {
      if (viewport.scrollLeft !== left || viewport.scrollTop !== top)
        localAnimations.forEach((animation) => animation.cancel())
    },
    { signal: AbortSignal.any([signal, lifetime.signal]) },
  )
  void Promise.allSettled(localAnimations.map((animation) => animation.finished)).then(() => {
    layer.remove()
    if (positionFrame) frame.style.position = position
    lifetime.abort()
  })
}
