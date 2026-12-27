import { fill } from "@docs-sdk-dev/web/client-labels"
import {
  findSurfaceAnchor,
  fragmentAnchor,
  isPrimaryNavigation,
} from "@docs-sdk-dev/web/anchor-navigation"

export function mount(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  const search = document.querySelector<HTMLButtonElement>("header .search > button")
  if (search && root.dataset.referenceSearchLabel) {
    search.setAttribute("aria-label", root.dataset.referenceSearchLabel)
    for (const label of search.querySelectorAll(".search-label, .search-label-wide"))
      label.textContent = root.dataset.referenceSearchLabel
  }
  const drawers = [...root.querySelectorAll<HTMLDetailsElement>("[data-reference-grid] > details")]
  const article = root.querySelector("main")
  const compact = new Set<HTMLDetailsElement>()
  function updateReader() {
    if (article) article.inert = drawers.some((d) => compact.has(d) && d.open)
  }
  function resize() {
    for (const drawer of drawers) {
      const narrow = !!drawer.querySelector("summary")?.getClientRects().length
      if (compact.has(drawer) === narrow) continue
      if (narrow) compact.add(drawer)
      else compact.delete(drawer)
      drawer.open = !narrow
    }
    updateReader()
  }
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.isComposing ||
        document.querySelector("dialog[open],[role=dialog][aria-modal=true]")
      )
        return
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest("textarea,input,select"))
      )
        return
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return
      const button = document.querySelector<HTMLButtonElement>("header .search > button")
      if (!button || button.disabled) return
      event.preventDefault()
      event.stopImmediatePropagation()
      button.click()
    },
    { capture: true, signal },
  )
  if (article && root.dataset.referenceKeywords)
    highlight(article, root.dataset.referenceKeywords, signal)
  const nav = root.querySelector<HTMLDetailsElement>("[data-reference-nav]")
  if (nav && root.querySelector("[data-reference-header]")) modulePicker(nav, signal)
  resize()
  // Reloading a fragment can restore the window but leave the nested article at the top.
  const anchor = fragmentAnchor(location.hash)
  if (article && anchor && !article.scrollTop)
    findSurfaceAnchor(article, anchor)?.scrollIntoView({ behavior: "instant" })
  if (drawers.length) {
    const observer = new ResizeObserver(resize)
    for (const drawer of drawers) observer.observe(drawer.querySelector("summary")!)
    signal.addEventListener("abort", () => observer.disconnect(), { once: true })
  }
  for (const drawer of drawers) {
    drawer.addEventListener(
      "toggle",
      () => {
        if (drawer.open && compact.has(drawer))
          for (const other of compact) if (other !== drawer) other.open = false
        updateReader()
        if (!drawer.open) return
        if (compact.has(drawer))
          drawer.querySelector("[aria-current]")?.scrollIntoView({ block: "center" })
        revealModule(drawer)
      },
      { signal },
    )
    drawer.addEventListener(
      "click",
      (event) => {
        if (
          compact.has(drawer) &&
          isPrimaryNavigation(event) &&
          event.target instanceof Element &&
          event.target.closest("a[href]")
        ) {
          drawer.open = false
          updateReader()
        }
      },
      { signal },
    )
    drawer.addEventListener(
      "keydown",
      (event) => {
        if (compact.has(drawer) && event.key === "Escape" && drawer.open) {
          drawer.open = false
          drawer.querySelector("summary")?.focus()
        }
      },
      { signal },
    )
  }
  function revealModule(surface: Element) {
    const current = surface.querySelector<HTMLElement>(
      '[data-reference-nav] a[aria-current="page"]',
    )
    const box = current?.closest("[data-reference-nav] > div")
    if (!current || !box?.clientHeight) return
    const item = current.getBoundingClientRect()
    const bounds = box.getBoundingClientRect()
    if (item.top < bounds.top) box.scrollTop += item.top - bounds.top
    else if (item.bottom > bounds.bottom) box.scrollTop += item.bottom - bounds.bottom
  }
  const list = nav?.querySelector<HTMLElement>(":scope > div")
  if (list) {
    const key =
      "docs:reference:" +
      document.querySelector<HTMLAnchorElement>("header [data-reference-brand], header .brand")
        ?.href
    const save = () => {
      try {
        if (list.clientHeight) sessionStorage.setItem(key, String(list.scrollTop))
      } catch {}
    }
    try {
      list.scrollTop = Number(sessionStorage.getItem(key))
    } catch {}
    window.addEventListener("pagehide", save, { signal })
    signal.addEventListener("abort", save, { once: true })
  }
  revealModule(root)
  const field = root.querySelector<HTMLElement>("[data-reference-filter]")
  const input = field?.querySelector("input")
  const count = field?.querySelector("span")
  const panel = root.querySelector<HTMLElement>("[data-reference-index] nav")
  const empty = panel?.querySelector<HTMLElement>("[data-reference-empty]")
  if (!field || !input || !count || !panel || !empty) return
  const links = [...panel.querySelectorAll<HTMLAnchorElement>("a[href]")]
  const title = root.querySelector("[data-reference-title]")?.textContent ?? ""
  const rows = links.map((link) => ({
    link,
    text: (title + "." + link.title + " " + link.textContent).toLowerCase(),
  }))
  field.hidden = false
  const filter = () => {
    const query = input.value.trim().toLowerCase()
    let total = 0
    for (const { link, text } of rows) {
      const omit = !text.includes(query)
      link.toggleAttribute("data-filtered", omit)
      if (!omit && !link.hidden) total++
    }
    count.textContent = String(total)
    empty.textContent = total
      ? ""
      : fill(empty.dataset.referenceEmpty!, { query: input.value.trim() })
    panel.scrollTop = 0
    if (!query) panel.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" })
  }
  input.addEventListener("input", filter, { signal })
  input.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" && event.key !== "ArrowDown") return
      event.preventDefault()
      const first = links.find((link) => !link.hidden && !link.hasAttribute("data-filtered"))
      if (event.key === "Enter") first?.click()
      else first?.focus()
    },
    { signal },
  )
  panel.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
      event.preventDefault()
      const shown = links.filter((link) => !link.hidden && !link.hasAttribute("data-filtered"))
      const next =
        shown.findIndex((link) => link === event.target) + (event.key === "ArrowUp" ? -1 : 1)
      if (next < 0) input.focus()
      else shown[next]?.focus()
    },
    { signal },
  )
  filter()
}

function highlight(article: HTMLElement, keywords: string, signal: AbortSignal) {
  const words = new Set(keywords.split(" "))
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        const text = target.textContent.trimEnd()
        const output = document.createDocumentFragment()
        let start = 0
        for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"|\b\w+\b/g)) {
          const token = match[0]
          const literal = token.startsWith('"')
          if (!literal && !words.has(token)) continue
          const span = document.createElement(literal ? "i" : "b")
          span.textContent = token
          output.append(text.slice(start, match.index), span)
          start = match.index + token.length
        }
        output.append(text.slice(start))
        target.parentElement?.removeAttribute("data-docs-tokens")
        target.replaceChildren(output)
      }
    },
    { root: article, rootMargin: "500px" },
  )
  article
    .querySelectorAll("pre[data-docs-code-text] code.language-text")
    .forEach((code) => observer.observe(code))
  signal.addEventListener("abort", () => observer.disconnect(), { once: true })
}

// Keep the server-rendered disclosure usable without JavaScript.
function modulePicker(nav: HTMLDetailsElement, signal: AbortSignal) {
  const groups = nav.querySelectorAll(":scope > div > nav > section")
  if (!groups.length) return
  const select = document.createElement("select")
  select.dataset.referencePicker = ""
  const summary = nav.querySelector("summary")!
  select.setAttribute("aria-label", summary.getAttribute("aria-label") || summary.textContent)
  if (!nav.querySelector("a[aria-current]")) {
    const placeholder = new Option(summary.textContent, "", true, true)
    placeholder.disabled = true
    select.add(placeholder)
  }
  for (const group of groups) {
    const options = document.createElement("optgroup")
    options.label = group.querySelector("h2")!.textContent
    for (const link of group.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const current = link.hasAttribute("aria-current")
      options.append(
        new Option(link.querySelector("span")!.textContent, link.href, current, current),
      )
    }
    select.append(options)
  }
  select.onchange = () => {
    const href = select.value
    select.selectedIndex = Array.from(select.options).findIndex((opt) => opt.defaultSelected)
    if (href) location.assign(href)
  }
  nav.before(select)
  signal.addEventListener("abort", () => select.remove(), { once: true })
}
