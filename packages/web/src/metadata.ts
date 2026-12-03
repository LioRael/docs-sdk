import type { ResolvedMetadata } from "@docs-sdk-dev/core"

export type MetadataHeadEntry =
  | { tag: "title"; text: string }
  | { tag: "meta" | "link"; attributes: Record<string, string> }
  | { tag: "script"; attributes: Record<string, string>; text: string }

export function metadataRobots({ index, follow, archive }: ResolvedMetadata["robots"]) {
  return [!index && "noindex", !follow && "nofollow", !archive && "noarchive"]
    .filter(Boolean)
    .join(", ")
}

export function metadataHead(metadata: ResolvedMetadata): MetadataHeadEntry[] {
  const entries: MetadataHeadEntry[] = [{ tag: "title", text: metadata.title }]
  const meta = (name: string, content: string | undefined, attribute = "name") => {
    if (content !== undefined && content !== "")
      entries.push({ tag: "meta", attributes: { [attribute]: name, content } })
  }
  const link = (attributes: Record<string, string>) => entries.push({ tag: "link", attributes })
  meta("description", metadata.description)
  meta("robots", metadataRobots(metadata.robots))
  if (metadata.canonical) link({ rel: "canonical", href: metadata.canonical })
  for (const { language, url } of metadata.alternates)
    link({ rel: "alternate", hreflang: language, href: url })
  const og = metadata.openGraph
  if (og) {
    for (const [name, value] of Object.entries({
      type: og.type,
      title: og.title,
      description: og.description,
      url: og.url,
      site_name: og.siteName,
      locale: og.locale,
      image: og.image?.url,
      "image:alt": og.image?.alt,
      "image:width": og.image?.width?.toString(),
      "image:height": og.image?.height?.toString(),
      "image:type": og.image?.type,
    }))
      meta("og:" + name, value, "property")
    for (const locale of og.alternateLocales ?? []) meta("og:locale:alternate", locale, "property")
  }
  const twitter = metadata.twitter
  if (twitter) {
    for (const [name, value] of Object.entries({
      card: twitter.card,
      title: twitter.title,
      description: twitter.description,
      site: twitter.site,
      creator: twitter.creator,
      image: twitter.image?.url,
      "image:alt": twitter.image?.alt,
    }))
      meta("twitter:" + name, value)
  }
  for (const value of metadata.jsonLd ?? [])
    entries.push({
      tag: "script",
      attributes: { type: "application/ld+json", "data-docs-metadata": "" },
      text: JSON.stringify(value)
        .replaceAll("<", "\\u003c")
        .replaceAll(">", "\\u003e")
        .replaceAll("&", "\\u0026"),
    })
  return entries
}

function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

export function metadataHtml(metadata: ResolvedMetadata) {
  return metadataHead(metadata)
    .map((entry) => {
      if (entry.tag === "title") return "<title>" + escape(entry.text) + "</title>"
      const attributes = Object.entries(entry.attributes)
        .map(([name, value]) => ` ${name}="${escape(value)}"`)
        .join("")
      return entry.tag === "script"
        ? "<script" + attributes + ">" + entry.text + "</script>"
        : "<" + entry.tag + attributes + ">"
    })
    .join("")
}
