import { fragment } from "./fragment.ts"

export function mount(signal: AbortSignal) {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-docs-toc] a[href^='#']"))
  if (!links.length) return
  const targets = new Map<string, Element>()
  for (const link of links) {
    const target = document.getElementById(fragment(link.hash)) ?? document.getElementById(link.getAttribute("href")!.slice(1))
    if (target) targets.set(link.hash, target.matches("section") ? target.querySelector("h2") ?? target : target)
  }
  const ordered = Array.from(targets).sort(([, left], [, right]) =>
    left === right ? 0 : left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
  const scrub = links.some(link => link.closest(".scrub-index"))
  const reading = scrub || links.some(link => link.closest(".archive-outline"))
  const archiveContents = document.querySelector<HTMLDetailsElement>(".archive-contents")
  archiveContents?.addEventListener("click", event => {
    if (event instanceof MouseEvent && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey &&
      event.target instanceof Element && event.target.closest("a")) archiveContents.open = false
  }, { signal })
  let lastPosition = -2
  function update() {
    let position = ordered.findLastIndex(([, target]) => target.getBoundingClientRect().top <= innerHeight / 4)
    if (reading && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
      position = Math.max(position, ordered.findIndex(([hash, target]) =>
        hash === location.hash && target.getBoundingClientRect().top < innerHeight))
    }
    if (reading) position = Math.max(0, position)
    if (position === lastPosition) return
    lastPosition = position
    const current = ordered[position]?.[0]
    for (const link of links) {
      if (link.hash === current) link.setAttribute("aria-current", "location")
      else link.removeAttribute("aria-current")
    }
  }
  let frame = 0
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0
      update()
    })
  }
  addEventListener("scroll", schedule, { passive: true, signal })
  addEventListener("resize", schedule, { signal })
  addEventListener("hashchange", schedule, { signal })
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true })
  document.querySelector(".outline .back-to-top")?.addEventListener("click", event => {
    if (!(event instanceof MouseEvent) || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })
  }, { signal })
  schedule()
}
