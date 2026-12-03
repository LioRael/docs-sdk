import { createElement } from "react"
import type { ResolvedMetadata } from "@docs-sdk-dev/core"
import { metadataHead, type MetadataHeadEntry } from "@docs-sdk-dev/web/metadata"

export function renderMetadataHead(entries: readonly MetadataHeadEntry[]) {
  return entries.map((entry, key) => {
    if (entry.tag === "title") return createElement("title", { key }, entry.text)
    if (entry.tag === "script")
      return createElement("script", {
        ...entry.attributes,
        key,
        dangerouslySetInnerHTML: { __html: entry.text },
      })
    if (entry.tag === "link") {
      const { hreflang, ...attributes } = entry.attributes
      return createElement("link", { ...attributes, key, hrefLang: hreflang })
    }
    return createElement("meta", { ...entry.attributes, key })
  })
}

/** Render the shared metadata in a server-rendered React document. */
export function DocsMetadata({ metadata }: { metadata: ResolvedMetadata }) {
  return renderMetadataHead(metadataHead(metadata))
}
