// Adapted from Fumadocs UI and Core 16.19.7 (MIT, Copyright 2023 Fuma).
// Ported from Lenso Docs. See fumadocs/LICENSE.
import {
  findSurfaceAnchor,
  fragmentAnchor,
  isPrimaryNavigation,
} from "@docs-sdk-dev/web/anchor-navigation"

const svgNamespace = "http://www.w3.org/2000/svg"

export function mount(signal: AbortSignal) {
  const outlines = [...document.querySelectorAll<HTMLElement>("[data-fumadocs-toc]")]
  const [first] = outlines
  if (!first) return

  function anchors(outline: HTMLElement) {
    return [...outline.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
  }

  const items = anchors(first).flatMap((link) => {
    const anchor = fragmentAnchor(link.hash)
    const target = anchor ? findSurfaceAnchor(document, anchor) : null
    const heading = target?.matches("section")
      ? (target.querySelector<HTMLElement>(":scope > h2") ?? target)
      : target
    return heading ? [{ heading, href: link.getAttribute("href"), label: link.textContent }] : []
  })
  if (!items.length) return

  const popover = document.querySelector<HTMLElement>(".fumadocs-toc-popover")
  const disclosure = popover?.querySelector("details")
  const panel = popover?.querySelector<HTMLElement>("#docs-toc-panel")
  const panelScroll = panel?.querySelector<HTMLElement>(".fumadocs-toc-scroll")
  const trigger = disclosure?.querySelector("summary")
  const label = popover?.querySelector(".fumadocs-toc-current")
  const visible = new Set<HTMLElement>()
  let primary: HTMLElement | undefined
  let lastRange: { start: number; end: number; movingUp: boolean } | undefined
  const segment = document.createElementNS(svgNamespace, "path")
  const motion = matchMedia("(prefers-reduced-motion: no-preference)")

  const tracks = outlines.flatMap((outline) => {
    const listNode = outline.querySelector<HTMLElement>(".fumadocs-toc-list")
    if (!listNode) return []
    const list = listNode
    const links = anchors(outline)
    const svg = document.createElementNS(svgNamespace, "svg")
    const rail = document.createElementNS(svgNamespace, "path")
    const activeTrack = document.createElementNS(svgNamespace, "svg")
    const highlight = document.createElementNS(svgNamespace, "path")
    const visual = document.createElement("div")
    const thumb = document.createElement("div")
    visual.className = "fumadocs-toc-visual"
    visual.setAttribute("aria-hidden", "true")
    svg.classList.add("fumadocs-toc-track")
    activeTrack.classList.add("fumadocs-toc-track", "fumadocs-toc-highlight")
    thumb.className = "fumadocs-toc-thumb"
    svg.append(rail)
    activeTrack.append(highlight)
    visual.append(svg, activeTrack, thumb)
    list.prepend(visual)
    const points: {
      href: string | null
      top: number
      bottom: number
      start: number
      end: number
    }[] = []
    function measure() {
      const bounds = list.getBoundingClientRect()
      if (!bounds.height) return
      points.length = 0
      let path = ""
      let length = 0
      let previous: { x: number; bottom: number } | undefined
      for (const link of links) {
        const rect = link.getBoundingClientRect()
        const style = getComputedStyle(link)
        const depth = Number(link.dataset.depth)
        const x = depth <= 2 ? 8.5 : depth === 3 ? 16.5 : 24.5
        const top = rect.top - bounds.top + parseFloat(style.paddingTop)
        const bottom = rect.bottom - bounds.top - parseFloat(style.paddingBottom)
        if (previous) {
          const curve = `C${previous.x} ${top - 4} ${x} ${previous.bottom + 4} ${x} ${top}`
          segment.setAttribute("d", `M${previous.x} ${previous.bottom} ${curve}`)
          length += segment.getTotalLength()
          path += ` ${curve}`
        } else path = `M${x} ${top}`
        path += ` L${x} ${bottom}`
        points.push({
          href: link.getAttribute("href"),
          top,
          bottom,
          start: length,
          end: length + bottom - top,
        })
        length += bottom - top
        previous = { x, bottom }
      }
      svg.setAttribute("height", String(bounds.height))
      activeTrack.setAttribute("height", String(bounds.height))
      rail.setAttribute("d", path)
      highlight.setAttribute("d", path)
      thumb.style.offsetPath = `path("${path}")`
    }
    return {
      list,
      links,
      activeTrack,
      thumb,
      points,
      measure,
      centered: null as HTMLAnchorElement | null,
    }
  })

  function render(center = true) {
    const active = visible.size
      ? items.filter(({ heading }) => visible.has(heading))
      : items.filter(({ heading }) => heading === primary)
    const activeHrefs = new Set(active.map((item) => item.href))
    const firstActive = active[0]
    const lastActive = active.at(-1)
    if (firstActive && lastActive) {
      const start = items.indexOf(firstActive)
      const end = items.indexOf(lastActive)
      if (!lastRange || start !== lastRange.start || end !== lastRange.end) {
        lastRange = {
          start,
          end,
          movingUp: lastRange !== undefined && (start < lastRange.start || end < lastRange.end),
        }
      }
    }
    if (label) label.textContent = firstActive?.label ?? ""
    if (popover) {
      const index = lastActive ? items.indexOf(lastActive) + 1 : 0
      popover.style.setProperty("--toc-progress", String((100 * index) / items.length))
    }

    const currentHref = items.find((item) => item.heading === primary)?.href
    for (const track of tracks) {
      const { list, links, activeTrack, thumb, points } = track
      let currentLink: HTMLAnchorElement | undefined
      for (const link of links) {
        const href = link.getAttribute("href")
        link.dataset.active = String(activeHrefs.has(href))
        if (href === currentHref) {
          link.setAttribute("aria-current", "location")
          currentLink = link
        } else link.removeAttribute("aria-current")
      }
      const firstPosition = points.find((point) => activeHrefs.has(point.href))
      const lastPosition = points.findLast((point) => activeHrefs.has(point.href))
      if (firstPosition && lastPosition) {
        activeTrack.style.clipPath = `polygon(0 ${firstPosition.top}px, 100% ${firstPosition.top}px, 100% ${lastPosition.bottom}px, 0 ${lastPosition.bottom}px)`
        thumb.style.offsetDistance = `${lastRange?.movingUp ? firstPosition.start : lastPosition.end}px`
        thumb.style.opacity = "1"
      } else {
        activeTrack.style.removeProperty("clip-path")
        thumb.style.opacity = "0"
      }
      const scroll = list.closest<HTMLElement>(".fumadocs-toc-scroll")
      if (
        center &&
        currentLink &&
        scroll &&
        scroll.clientHeight &&
        currentLink !== track.centered
      ) {
        const viewport = scroll.getBoundingClientRect()
        const target = currentLink.getBoundingClientRect()
        scroll.scrollBy({
          top: target.top + target.height / 2 - viewport.top - viewport.height / 2,
          behavior: motion.matches && track.centered ? "smooth" : "instant",
        })
        track.centered = currentLink
      }
    }
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const heading = entry.target as HTMLElement
        if (entry.intersectionRatio >= 0.9) visible.add(heading)
        else visible.delete(heading)
      }
      if (!primary || !visible.has(primary)) {
        const center = (entries[0]?.rootBounds?.height ?? innerHeight) / 2
        primary =
          items.find(({ heading }) => visible.has(heading))?.heading ??
          items.findLast(({ heading }) => {
            const rect = heading.getBoundingClientRect()
            return rect.height > 0 && rect.top < center
          })?.heading
      }
      render()
    },
    { threshold: 0.9 },
  )
  for (const { heading } of items) observer.observe(heading)

  const resize = new ResizeObserver(() => {
    for (const track of tracks) track.measure()
    render(false)
  })
  for (const { list } of tracks) resize.observe(list)
  if (popover && disclosure && panel && panelScroll && trigger) {
    // Keep the measured panel mounted during closing, as Base UI does. The
    // details element still supplies the disclosure trigger and the no-JS fallback.
    popover.append(panel)
    popover.dataset.panelReady = ""
    trigger.setAttribute("aria-controls", panel.id)
    let panelFrame = 0
    const syncPanel = () => {
      const open = disclosure.open
      panel.inert = !open
      trigger.setAttribute("aria-expanded", String(open))
      cancelAnimationFrame(panelFrame)
      if (motion.matches) {
        panelFrame = requestAnimationFrame(() => {
          if (open) panel.setAttribute("data-panel-open", "")
          else panelFrame = requestAnimationFrame(() => panel.removeAttribute("data-panel-open"))
        })
      } else panel.toggleAttribute("data-panel-open", open)
      if (!open) return
      for (const track of tracks) track.measure()
      render()
    }
    const panelResize = new ResizeObserver(() => {
      const height = panelScroll.getBoundingClientRect().height
      if (height > 0) panel.style.setProperty("--toc-panel-height", `${height}px`)
    })
    panelResize.observe(panelScroll)
    disclosure.addEventListener("toggle", syncPanel, { signal })
    signal.addEventListener(
      "abort",
      () => {
        panelResize.disconnect()
        cancelAnimationFrame(panelFrame)
      },
      { once: true },
    )
    syncPanel()
  }
  for (const outline of outlines) {
    outline.addEventListener(
      "click",
      (event) => {
        if (
          event.defaultPrevented ||
          !(event.target instanceof Element) ||
          !isPrimaryNavigation(event)
        )
          return
        const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]')
        const heading = items.find((item) => item.href === link?.getAttribute("href"))?.heading
        if (!heading) return
        primary = heading
        if (disclosure && popover?.contains(outline)) {
          disclosure.open = false
          heading.tabIndex = -1
          heading.focus({ preventScroll: true })
        }
        render(false)
      },
      { signal },
    )
  }
  document.addEventListener(
    "click",
    (event) => {
      if (disclosure?.open && event.target instanceof Node && !popover?.contains(event.target))
        disclosure.open = false
    },
    { signal },
  )
  popover?.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !disclosure?.open) return
      disclosure.open = false
      trigger?.focus()
    },
    { signal },
  )
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect()
      resize.disconnect()
    },
    { once: true },
  )
}
