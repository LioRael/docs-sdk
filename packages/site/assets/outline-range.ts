import { findSurfaceAnchor, fragmentAnchor } from "@docs-sdk-dev/web/anchor-navigation"
import { siteReadingPane } from "./site-reading.ts"

export function currentAtOutlineEnd(pane: HTMLElement, targets: readonly Element[]) {
  if (pane.scrollHeight - pane.clientHeight - pane.scrollTop > 1) return
  const top = pane.getBoundingClientRect().top + pane.clientTop
  const bottom = top + pane.clientHeight
  const visible = targets.filter((target) => {
    const rect = target.getBoundingClientRect()
    return rect.height > 0 && rect.bottom > top && rect.top < bottom
  })
  const anchor = fragmentAnchor(location.hash)
  const fragment = anchor && findSurfaceAnchor(pane, anchor)
  return (
    visible.find((target) => target === fragment || target.parentElement === fragment) ??
    visible.at(-1)
  )
}

export function mountOutlineRange(signal: AbortSignal) {
  const readingPane = siteReadingPane()
  if (!readingPane) return
  const pane = readingPane
  function readLinks(track: HTMLElement) {
    return Array.from(track.querySelectorAll<HTMLAnchorElement>("a[href^='#']")).flatMap((link) => {
      const anchor = fragmentAnchor(link.hash)
      const element = anchor && findSurfaceAnchor(pane, anchor)
      if (!element) return []
      const target = element.matches("section")
        ? (element.querySelector(":scope > h2") ?? element)
        : element
      return [{ link, target }]
    })
  }
  const tracks = Array.from(
    document.querySelectorAll<HTMLElement>("[data-docs-outline-range]"),
    (track) => {
      const marker = document.createElement("span")
      marker.className = "islands-outline-range"
      marker.hidden = true
      marker.setAttribute("aria-hidden", "true")
      track.prepend(marker)
      return { track, marker, links: readLinks(track) }
    },
  )

  const visible = new Set<Element>()

  function sync(animate: boolean) {
    const paneTop = pane.getBoundingClientRect().top
    const ranges = tracks.map(({ track, links }) => {
      const box = track.getBoundingClientRect()
      const shown = links.filter(({ link, target }) => !link.hidden && visible.has(target))
      if (!shown.length) {
        const current = links.find(({ link }) => link.getAttribute("aria-current") === "location")
        if (current && current.target.getBoundingClientRect().top < paneTop) shown.push(current)
      }
      const first = shown[0]?.link.getBoundingClientRect()
      const last = shown.at(-1)?.link.getBoundingClientRect()
      return {
        shown: new Set(shown),
        inset:
          first?.height && last?.height
            ? [first.top - box.top, box.bottom - last.bottom]
            : undefined,
      }
    })

    tracks.forEach(({ track, marker, links }, index) => {
      const { shown, inset } = ranges[index]!
      marker.toggleAttribute("data-moving", !!inset && animate && !marker.hidden)
      marker.toggleAttribute("hidden", !inset)
      track.toggleAttribute("data-range-active", !!inset)
      if (inset) {
        marker.style.top = `${inset[0]}px`
        marker.style.bottom = `${inset[1]}px`
      }
      for (const entry of links)
        entry.link.toggleAttribute("data-viewport-active", shown.has(entry))
    })
  }

  const intersection = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRect.height > 0) visible.add(entry.target)
        else visible.delete(entry.target)
      }
      sync(true)
    },
    { root: pane },
  )
  const resize = new ResizeObserver(() => sync(false))
  let targets = new Set<Element>()
  function trackHeadings() {
    const next = new Set(tracks.flatMap(({ links }) => links.map(({ target }) => target)))
    for (const target of targets) {
      if (next.has(target)) continue
      intersection.unobserve(target)
      visible.delete(target)
    }
    for (const target of next) {
      if (!targets.has(target)) intersection.observe(target)
    }
    targets = next
  }

  const changes = new MutationObserver((records) => {
    const changesOutline = records.some(
      (record) => record.target instanceof HTMLAnchorElement && !pane.contains(record.target),
    )
    const linksChanged = records.some(
      (record) =>
        !pane.contains(record.target) &&
        (record.type === "childList" || record.attributeName === "href"),
    )
    if (linksChanged || [...targets].some((target) => !pane.contains(target))) {
      for (const item of tracks) {
        // Hydration can replace a heading without moving it. Keep its range until
        // IntersectionObserver reports the replacement's actual position.
        const active = new Set(
          item.links.filter(({ target }) => visible.has(target)).map(({ link }) => link),
        )
        item.links = readLinks(item.track)
        for (const { link, target } of item.links)
          if (!targets.has(target) && active.has(link)) visible.add(target)
      }
      trackHeadings()
      sync(false)
    } else if (changesOutline) sync(true)
  })
  trackHeadings()
  changes.observe(pane, { childList: true, subtree: true })
  for (const { track } of tracks) {
    resize.observe(track)
    changes.observe(track, {
      attributeFilter: ["aria-current", "href", "hidden"],
      childList: true,
      subtree: true,
    })
  }

  signal.addEventListener(
    "abort",
    () => {
      intersection.disconnect()
      resize.disconnect()
      changes.disconnect()
      for (const { track, marker, links } of tracks) {
        marker.remove()
        track.removeAttribute("data-range-active")
        for (const { link } of links) link.removeAttribute("data-viewport-active")
      }
    },
    { once: true },
  )
}
