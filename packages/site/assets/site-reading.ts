export function siteReadingPane(): HTMLElement | undefined {
  const article = document.querySelector<HTMLElement>("[data-docs-layout] > main")
  if (
    article &&
    getComputedStyle(article).getPropertyValue("--docs-reading-scroll").trim() === "pane"
  )
    return article
}

export function siteReadingPosition(): [number, number] {
  const pane = siteReadingPane()
  return pane ? [pane.scrollLeft, pane.scrollTop] : [scrollX, scrollY]
}

export function moveSiteReading(position: [number, number], behavior: ScrollBehavior = "instant") {
  ;(siteReadingPane() ?? window).scrollTo({ left: position[0], top: position[1], behavior })
}
