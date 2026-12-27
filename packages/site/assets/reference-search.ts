import type { ReferenceOptions } from "@docs-sdk-dev/web/theme"

type RecordRow = {
  name: string
  kind: string
  url: string
  description: string
  key: string
  short: string
}
type Index = NonNullable<ReferenceOptions["searchIndex"]>

function records(data: unknown) {
  if (!Array.isArray(data)) throw new Error("Invalid reference index")
  const rows: RecordRow[] = []
  for (const row of data) {
    if (!Array.isArray(row)) continue
    const columns: unknown[] = row
    const [name, kind, url, description = ""] = columns
    if (
      typeof name !== "string" ||
      typeof kind !== "string" ||
      typeof description !== "string" ||
      typeof url !== "string"
    )
      continue
    if (!URL.canParse(url, location.href)) continue
    const target = new URL(url, location.href)
    if (target.origin !== location.origin || !["http:", "https:"].includes(target.protocol))
      continue
    const key = name.toLowerCase().replace(/\s+/g, ".")
    rows.push({
      name,
      kind,
      url: target.href,
      description,
      key,
      short: key.slice(key.lastIndexOf(".") + 1),
    })
  }
  return rows
}

function matches(rows: RecordRow[], value: string, options: Index) {
  const exact = value
    .trim()
    .replace(/::|\s+/g, ".")
    .replace(/\(\)$/, "")
  const q = exact.toLowerCase()
  const phrase = value.trim().toLowerCase()
  if (!q)
    return options.suggestions?.length
      ? rows
          .filter((x) => options.suggestions?.includes(x.name))
          .sort(
            (a, b) => options.suggestions!.indexOf(a.name) - options.suggestions!.indexOf(b.name),
          )
      : rows.slice(0, 8)
  function score(x: RecordRow) {
    if (x.name === exact) return 0
    if (x.key === q) return 1
    if (x.short === q) return 2
    if (x.key.endsWith("." + q)) return 3
    if (x.key.startsWith(q)) return 4
    if (x.short.startsWith(q)) return 5
    if (x.key.includes(q)) return 6
    return 7
  }
  return rows
    .filter(
      (x) =>
        x.key.includes(q) || (phrase.length >= 3 && x.description.toLowerCase().includes(phrase)),
    )
    .sort(
      (a, b) => score(a) - score(b) || a.key.length - b.key.length || a.key.localeCompare(b.key),
    )
    .slice(0, 60)
}

// The same dialog handles both the publication index and a symbol catalog.
export function referenceSearch() {
  const root = document.querySelector<HTMLElement>("[data-reference-search-index]")
  const source = root?.dataset.referenceSearchIndex
  if (!source) return
  const options = JSON.parse(source) as Index
  let loaded: RecordRow[] | undefined
  return {
    placeholder: options.placeholder,
    label: root?.dataset.referenceSearchLabel,
    async search(text: string, signal: AbortSignal) {
      if (!loaded) {
        const response = await fetch(options.url, { signal, mode: "same-origin" })
        if (!response.ok) throw new Error("Could not load symbol index")
        loaded = records(await response.json())
      }
      return matches(loaded, text, options).map(({ name, kind, url, description }) => {
        const start = Math.max(0, description.toLowerCase().indexOf(text.trim().toLowerCase()) - 36)
        const snippet = description
          .slice(start, start + 120)
          .replace(/\[\[([^\]]+)\]\]/g, "$1")
          .replace(/[\x60#]/g, "")
          .replace(/\s+/g, " ")
          .trim()
        return {
          title: name,
          route: url,
          category: kind,
          snippet: (start ? "…" : "") + snippet + (description.length > start + 120 ? "…" : ""),
        }
      })
    },
  }
}
