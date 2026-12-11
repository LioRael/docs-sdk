import {
  defaultContextMotion,
  motionPolicy,
  type Policy,
  type Kind,
  type Trigger,
} from "./motion-policy.ts"
import { playCode, snapshotCode } from "./code-motion.ts"
import { moveSiteReading, siteReadingPane, siteReadingPosition } from "./site-reading.ts"

export { mountInstallMotion } from "./install-motion.ts"

const headingSelector = "h2[id], h3[id], h4[id], h5[id], h6[id]"
const codeSelector = "pre > code"
const previewSelector = "[data-docs-example-frame]"
const proseSelector = ".prose :is(p, li, tr, dt, dd, blockquote, aside)"
const options = { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }

function readBlocks(page: HTMLElement, policies: readonly Policy[]) {
  const groups = new Map<string, Element[]>()
  let heading = ""
  for (const node of page.querySelectorAll(
    [headingSelector, codeSelector, proseSelector, previewSelector].join(", "),
  )) {
    const section = node.closest("section[id]")?.id ?? ""
    if (node.matches(headingSelector)) {
      heading = node.id
    }
    const kind: Kind = node.matches(codeSelector)
      ? "code"
      : node.matches(previewSelector)
        ? "preview"
        : "prose"
    if (
      policies.some(
        ({ content, sections }) =>
          (content && !content.includes(kind)) ||
          (sections && !sections.includes(section) && !sections.includes(heading)),
      )
    )
      continue
    if (
      kind === "prose" &&
      node.parentElement?.closest(`${proseSelector}, pre, ${previewSelector}`)
    )
      continue
    const block = node.closest<HTMLElement>("[data-docs-motion-block]")?.dataset.docsMotionBlock
    const key = JSON.stringify([
      section,
      kind === "code" || !section ? heading : "",
      kind,
      node.localName,
      block,
      node.id,
    ])
    const group = groups.get(key)
    if (group) group.push(node)
    else groups.set(key, [node])
  }
  return groups
}

function visible(box: DOMRect) {
  return (
    box.width > 0 &&
    box.height > 0 &&
    box.bottom > 0 &&
    box.top < innerHeight &&
    box.right > 0 &&
    box.left < innerWidth
  )
}

function textAppearance(node: Element) {
  const style = getComputedStyle(node)
  return {
    color: style.color,
    font: style.font,
    lineHeight: style.lineHeight,
    direction: style.direction,
  }
}

function snapshot(node: Element, animate: boolean, lightweight: boolean) {
  const rect = node.getBoundingClientRect()
  const text = node.textContent ?? ""
  const code = node.matches(codeSelector)
  return {
    rect,
    text,
    frame: code ? node.closest("pre")!.getBoundingClientRect() : undefined,
    code: animate && code && visible(rect) ? snapshotCode(node) : undefined,
    appearance:
      animate && !lightweight && !code && visible(rect) ? textAppearance(node) : undefined,
  }
}

function pairBlocks(old: ReturnType<typeof snapshot>[], next: Element[]) {
  const byText = new Map<string, ReturnType<typeof snapshot>[]>()
  for (const item of old) {
    const matches = byText.get(item.text)
    if (matches) matches.push(item)
    else byText.set(item.text, [item])
  }
  const pairs = next.map((node) => ({
    node,
    before: byText.get(node.textContent ?? "")?.shift(),
  }))
  const unmatched = pairs.filter(({ before }) => !before)
  const removed = Array.from(byText.values()).flat()
  if (unmatched.length === 1 && removed.length === 1) unmatched[0]!.before = removed.pop()
  return { pairs, removed }
}

function changedTextRects(node: Element, before: string, after: string) {
  const original = Array.from(before)
  const incoming = Array.from(after)
  let prefix = 0
  let suffix = 0
  while (prefix < original.length && original[prefix] === incoming[prefix]) prefix++
  while (
    suffix < Math.min(original.length, incoming.length) - prefix &&
    original.at(-1 - suffix) === incoming.at(-1 - suffix)
  )
    suffix++
  if (!prefix && !suffix) return []
  let start = incoming.slice(0, prefix).join("").length
  let end = incoming.slice(0, incoming.length - suffix).join("").length
  if (start === end) return []
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  const rects: DOMRect[] = []
  for (let text = walker.nextNode(); text && end > 0; text = walker.nextNode()) {
    const size = text.textContent?.length ?? 0
    if (start < size && end > 0) {
      const range = document.createRange()
      range.setStart(text, Math.max(0, start))
      range.setEnd(text, Math.min(size, end))
      rects.push(...Array.from(range.getClientRects()))
    }
    start -= size
    end -= size
  }
  return rects
}

export function contextMotion(
  current: HTMLElement | null,
  incoming: HTMLElement | null,
  trigger: Trigger,
  animateChange: boolean,
) {
  if (!current?.dataset.docsMotion || !incoming?.dataset.docsMotion) return
  const motion = matchMedia("(prefers-reduced-motion: no-preference)")
  const canAnimate =
    animateChange && motion.matches && typeof Element.prototype.animate === "function"
  const from = motionPolicy(current, trigger)
  const to = motionPolicy(incoming, trigger)
  if (!from || !to) return
  if (
    trigger === "template-navigation" &&
    (!current.dataset.docsMotionTemplate ||
      current.dataset.docsMotionTemplate !== incoming.dataset.docsMotionTemplate)
  )
    return

  const lightweight = from === defaultContextMotion || to === defaultContextMotion
  const policies = [from, to]
  const groups = readBlocks(incoming, policies)
  const destination = incoming
  const previous = new Map(
    Array.from(readBlocks(current, policies), ([key, nodes]) => [
      key,
      nodes.map((node) => snapshot(node, canAnimate, lightweight)),
    ]),
  )
  const changes = Array.from(new Set([...previous.keys(), ...groups.keys()]), (key) =>
    pairBlocks(previous.get(key) ?? [], groups.get(key) ?? []),
  )
  const readingPane = siteReadingPane()?.getBoundingClientRect()
  const line = (readingPane?.top ?? 0) + 24
  const center = (line + (readingPane?.bottom ?? innerHeight)) / 2
  const pairs = changes.flatMap(({ pairs }) => pairs)

  function readingAnchor() {
    if (trigger === "template-navigation" || siteReadingPosition()[1] <= 1) return
    if (trigger === "context") {
      const code = pairs
        .filter(
          ({ before }) =>
            before?.frame &&
            visible(before.frame) &&
            before.frame.bottom > line &&
            before.frame.top < (readingPane?.bottom ?? innerHeight),
        )
        .sort(
          (left, right) =>
            Math.abs(left.before!.frame!.top + left.before!.frame!.height / 2 - center) -
            Math.abs(right.before!.frame!.top + right.before!.frame!.height / 2 - center),
        )[0]
      if (code?.before?.frame)
        return { target: code.node.closest("pre")!, top: code.before.frame.top }
    }
    const text = pairs
      .filter(
        ({ node, before }) =>
          before?.text === node.textContent &&
          before.rect.bottom > line &&
          before.rect.top <= line + 80,
      )
      .sort((left, right) => left.before!.rect.top - right.before!.rect.top)[0]
    if (text?.before) return { target: text.node, top: text.before.rect.top }
  }

  const anchor = readingAnchor()
  function alignReading() {
    if (!anchor?.target.isConnected) return
    const [x, y] = siteReadingPosition()
    const delta = anchor.target.getBoundingClientRect().top - anchor.top
    if (Math.abs(delta) > 0.5) moveSiteReading([x, y + delta])
  }

  function trackReading(signal: AbortSignal) {
    if (trigger !== "context" || !anchor || signal.aborted) return
    const guard = new AbortController()
    const release = () => guard.abort()
    const input = { capture: true, passive: true, once: true, signal: guard.signal }
    for (const event of ["wheel", "pointerdown", "touchstart", "keydown", "pagehide"])
      window.addEventListener(event, release, input)
    signal.addEventListener("abort", release, { once: true, signal: guard.signal })
    const observer = new ResizeObserver(alignReading)
    // A live preview may replace its static markup before the next resize notification.
    const previewChanges = new MutationObserver(alignReading)
    previewChanges.observe(destination, {
      subtree: true,
      attributeFilter: [
        "data-docs-example-ready",
        "data-docs-example-settled",
        "data-docs-mounted",
      ],
    })
    // Lazy examples above the anchor can finish after the route shell has mounted.
    for (
      let ancestor: Element | null = anchor.target;
      ancestor && ancestor !== destination;
      ancestor = ancestor.parentElement
    ) {
      observer.observe(ancestor)
      for (
        let sibling = ancestor.previousElementSibling;
        sibling;
        sibling = sibling.previousElementSibling
      )
        observer.observe(sibling)
    }
    const timer = window.setTimeout(release, 1000)
    guard.signal.addEventListener(
      "abort",
      () => {
        observer.disconnect()
        previewChanges.disconnect()
        window.clearTimeout(timer)
      },
      { once: true },
    )
  }

  function play(signal: AbortSignal) {
    if (signal.aborted || !canAnimate || !motion.matches) return
    const animations: Animation[] = []
    const overlays: HTMLElement[] = []
    function animate(
      node: Element,
      frames: Keyframe[],
      overlay?: HTMLElement,
      timing: KeyframeAnimationOptions = options,
    ) {
      const animation = node.animate(frames, timing)
      animations.push(animation)
      void animation.finished.then(
        () => overlay?.remove(),
        () => overlay?.remove(),
      )
      return animation
    }
    function overlay(rect: DOMRect, extra: Partial<CSSStyleDeclaration>) {
      const node = document.createElement("span")
      node.setAttribute("aria-hidden", "true")
      node.setAttribute("data-docs-document-motion-overlay", "")
      node.inert = true
      Object.assign(
        node.style,
        {
          position: "fixed",
          pointerEvents: "none",
          display: "block",
          zIndex: "1",
          top: rect.top + "px",
          left: rect.left + "px",
          width: rect.width + "px",
          height: rect.height + "px",
        },
        extra,
      )
      destination.append(node)
      overlays.push(node)
      return node
    }
    for (const { pairs, removed } of changes) {
      for (const { node, before } of pairs) {
        if (!node.isConnected) continue
        const rect = node.getBoundingClientRect()
        if (!visible(rect) || (lightweight && !before)) continue
        if (node.matches(codeSelector)) {
          if (before?.text === node.textContent) {
            if (before.code) {
              const [left, top] = before.code.scroll
              node.closest("pre")!.scrollTo({ left, top, behavior: "instant" })
            }
            continue
          }
          if (before?.code)
            playCode(
              node,
              before.code,
              (target, frames, timing) => animate(target, frames, undefined, timing),
              signal,
            )
          else animate(node, [{ opacity: 0.62 }, { opacity: 1 }])
          continue
        }
        if (!before) {
          animate(node, [
            { opacity: 0, translate: "0 4px" },
            { opacity: 1, translate: "0 0" },
          ])
          continue
        }
        const same = before.text === node.textContent
        if (same && trigger !== "preview-update") continue
        if (lightweight) {
          animate(node, [{ opacity: 0.72 }, { opacity: 1 }])
          continue
        }
        const x = before.rect.left - rect.left
        const y = before.rect.top - rect.top
        if (visible(before.rect) && (Math.abs(x) >= 1 || Math.abs(y) >= 1))
          animate(node, [{ translate: `${x}px ${y}px` }, { translate: "0 0" }])
        if (same || node.matches(previewSelector)) continue
        const changes = changedTextRects(node, before.text, node.textContent ?? "").filter(visible)
        for (const part of changes) {
          const shade = overlay(part, {
            backgroundColor: "color-mix(in srgb, currentColor 16%, transparent)",
            borderRadius: "2px",
          })
          animate(shade, [{ opacity: 1 }, { opacity: 0 }], shade)
        }
        if (!changes.length) animate(node, [{ opacity: 0.55 }, { opacity: 1 }])
      }
      for (const before of lightweight ? [] : removed) {
        if (!before.appearance || !before.text.trim()) continue
        const copy = overlay(before.rect, { ...before.appearance, overflow: "hidden" })
        copy.textContent = before.text
        animate(copy, [{ opacity: 1 }, { opacity: 0, translate: "0 -4px" }], copy)
      }
    }
    if (!animations.length) return
    const cancel = () => {
      animations.forEach((animation) => animation.cancel())
      overlays.forEach((node) => node.remove())
    }
    const events = new AbortController()
    signal.addEventListener("abort", cancel, { once: true, signal: events.signal })
    motion.addEventListener("change", cancel, { once: true, signal: events.signal })
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() =>
      events.abort(),
    )
  }
  return { alignReading, trackReading, play }
}
