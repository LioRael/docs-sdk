const headingSelector = ":is(h2, h3, h4, h5, h6)[data-docs-editor-heading-link]"

/** Add temporary anchors to the published outline while the author edits. */
export function mountDraftOutline(article: HTMLElement, signal: AbortSignal) {
  const doc = article.ownerDocument
  const outlines = [...doc.querySelectorAll<HTMLElement>("[data-docs-toc], .outline nav")]
    .filter((outline) => !article.contains(outline) && outline.querySelector("a[data-level]"))
    .map((outline) => ({
      outline,
      drafts: new Map<HTMLElement, HTMLAnchorElement>(),
    }))
  if (!outlines.length) return

  const publishedHeadings = new Set(article.querySelectorAll(headingSelector))
  const publishedIDs = new Set(
    [...article.querySelectorAll<HTMLElement>("[id]")].map((node) => node.id),
  )
  const previewIDs = new Set<string>()
  let nextID = 0

  function sync() {
    const headings = [...article.querySelectorAll<HTMLElement>(headingSelector)].filter(
      (heading) =>
        !publishedHeadings.has(heading) &&
        !publishedIDs.has(heading.id) &&
        heading.textContent.trim(),
    )
    const current = new Set(headings)
    for (const { outline, drafts } of outlines) {
      for (const [heading, link] of drafts) {
        if (current.has(heading)) continue
        entry(link).remove()
        drafts.delete(heading)
      }
      for (const heading of headings) {
        if (!heading.id) {
          let id: string
          do id = "docs-draft-heading-" + ++nextID
          while (doc.getElementById(id))
          heading.id = id
          previewIDs.add(id)
        }
        let link = drafts.get(heading)
        if (!link) {
          link = doc.createElement("a")
          link.href = "#" + encodeURIComponent(heading.id)
          drafts.set(heading, link)
          link.addEventListener(
            "click",
            (event) => {
              if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                return
              event.preventDefault()
              heading.scrollIntoView()
            },
            { signal },
          )
          const links = [...outline.querySelectorAll<HTMLAnchorElement>("a[data-level][href^='#']")]
          const next = links.find((candidate) => {
            const target = doc.getElementById(fragment(candidate.hash))
            return (
              target &&
              article.contains(target) &&
              (heading.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
            )
          })
          const adjacent = next ?? links.at(-1)
          if (adjacent?.parentElement?.localName === "li") {
            const item = doc.createElement("li")
            item.append(link)
            if (next) entry(adjacent).before(item)
            else entry(adjacent).parentElement?.append(item)
          } else if (next) next.before(link)
          else outline.append(link)
        }
        link.dataset.level = heading.tagName.slice(1)
        if (link.textContent !== heading.textContent) link.textContent = heading.textContent
      }
    }
  }

  function entry(link: HTMLAnchorElement) {
    return link.parentElement?.localName === "li" ? link.parentElement : link
  }

  function fragment(hash: string) {
    try {
      return decodeURIComponent(hash.slice(1))
    } catch {
      return hash.slice(1)
    }
  }

  const observer = new MutationObserver((records) => {
    if (
      records.some(({ target, addedNodes, removedNodes }) => {
        const element = target instanceof Element ? target : target.parentElement
        return (
          element?.closest(headingSelector) ||
          [...addedNodes, ...removedNodes].some(
            (node) =>
              node instanceof Element &&
              (node.matches(headingSelector) || node.querySelector(headingSelector)),
          )
        )
      })
    )
      sync()
  })
  observer.observe(article, { childList: true, characterData: true, subtree: true })
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect()
      for (const { drafts } of outlines) for (const link of drafts.values()) entry(link).remove()
      for (const node of article.querySelectorAll("[id]"))
        if (previewIDs.has(node.id)) node.removeAttribute("id")
    },
    { once: true },
  )
}
