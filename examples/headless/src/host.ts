import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"
import { isPublicationPath, type Manifest } from "@docs-sdk-dev/reader"
import { createHeadlessDocs, type HeadlessPage } from "@docs-sdk-dev/web/headless"

const article = document.querySelector("main")!
const topics = document.querySelector<HTMLElement>("#topics")!
const outline = document.querySelector<HTMLElement>("#outline")!
const versions = document.querySelector<HTMLSelectElement>("#versions")!
const search = document.querySelector<HTMLInputElement>("#search")!
const results = document.querySelector<HTMLUListElement>("#results")!

async function readText(path: string, options?: { signal?: AbortSignal }) {
  if (!isPublicationPath(path)) throw new Error("Invalid publication path")
  const response = await fetch("/publication/" + path, { signal: options?.signal })
  if (!response.ok) throw new Error("Publication unavailable.")
  return response.text()
}

const manifest = JSON.parse(await readText("manifest.json")) as Manifest
const docs = createHeadlessDocs({ reader: { manifest, readText } })
const first = docs.resolvePage({ identity: "guide/install" })
const initialRoute =
  first.status === "exact" || first.status === "fallback" ? first.document.route : ""
let current: HeadlessPage | undefined
let pageRequest = new AbortController()
let searchRequest = new AbortController()

function hostHref(route: string) {
  return "#" + route
}
function link(label: string, route: string, selected?: boolean) {
  const anchor = document.createElement("a")
  anchor.textContent = label
  anchor.href = hostHref(route)
  if (selected) anchor.setAttribute("aria-current", "page")
  return anchor
}
function list(links: readonly HTMLElement[]) {
  const items = document.createElement("ul")
  for (const anchor of links) {
    const item = document.createElement("li")
    item.append(anchor)
    items.append(item)
  }
  return items
}

async function navigate() {
  pageRequest.abort()
  searchRequest.abort()
  results.replaceChildren()
  results.hidden = true
  pageRequest = new AbortController()
  const { signal } = pageRequest
  const [route, anchor] = (location.hash.slice(1) || initialRoute).split("#", 2)
  const selected = docs.resolveRoute(route ?? "")
  current = selected.status === "exact" ? selected : undefined
  if (!current) {
    article.textContent = "This document is not available."
    topics.replaceChildren()
    outline.replaceChildren()
    versions.replaceChildren()
    versions.disabled = true
    return
  }
  const page = current
  topics.replaceChildren(
    list(
      page.navigation.groups.flatMap((group) =>
        group.items.map((item) => link(item.title, item.route, item.current)),
      ),
    ),
  )
  outline.replaceChildren(
    list(
      page
        .selectOutline()
        .map((heading) => link(heading.text, page.document.route + "#" + heading.anchor)),
    ),
  )
  const choices =
    page.navigation.switchers.find((item) => item.dimension === "version")?.choices ?? []
  versions.replaceChildren(
    ...choices.map(({ value, route: target, current: active }) => {
      const option = new Option(value, target ?? "", active, active)
      option.disabled = !target
      return option
    }),
  )
  versions.disabled = choices.length < 2
  try {
    const body = await page.read(undefined, { signal })
    if (signal.aborted) return
    if (!body) throw new Error("Document content unavailable.")
    // This host opts into the portable Markdown projection. Native views are a separate opt-in.
    article.innerHTML = projectContent(parseContentMarkdown(body.markdown).content).html
    if (anchor) document.getElementById(anchor)?.scrollIntoView()
  } catch {
    if (!signal.aborted) article.textContent = "Document content unavailable."
  }
}
versions.addEventListener("change", () => {
  if (versions.value) location.hash = hostHref(versions.value)
})
search.addEventListener("input", () => {
  searchRequest.abort()
  searchRequest = new AbortController()
  const { signal } = searchRequest
  const query = search.value.trim()
  results.replaceChildren()
  results.hidden = true
  if (!query || !current) return
  void docs
    .search(query, { page: current, signal, limit: 8 })
    .then((matches) => {
      if (signal.aborted) return
      for (const match of matches) {
        const item = document.createElement("li")
        item.append(link(match.title, match.route))
        results.append(item)
      }
      if (!matches.length) {
        const empty = document.createElement("li")
        empty.textContent = "No matching documents in this edition."
        results.append(empty)
      }
      results.hidden = false
    })
    .catch(() => {
      if (!signal.aborted) results.hidden = true
    })
})
window.addEventListener("hashchange", () => void navigate())
void navigate()
