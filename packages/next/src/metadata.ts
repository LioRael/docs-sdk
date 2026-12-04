import type { Metadata } from "next"
import type { ResolvedMetadata } from "@docs-sdk-dev/core"
import { metadataHead, metadataRobots } from "@docs-sdk-dev/web/metadata"
import { renderMetadataHead } from "@docs-sdk-dev/react/server"

// Next fills absent social fields from OG and the page. Emit the resolved tags directly when a user disabled such a field.
function needsExactSocial(metadata: ResolvedMetadata) {
  const { description, openGraph, twitter } = metadata
  return Boolean(
    (openGraph && (!twitter || (!openGraph.description && description))) ||
    (twitter && !twitter.description && (openGraph?.description || description)) ||
    openGraph?.image?.url.startsWith("/") ||
    twitter?.image?.url.startsWith("/"),
  )
}

export function toNextMetadata(metadata: ResolvedMetadata): Metadata {
  const { title, description, canonical, alternates, openGraph, twitter } = metadata
  const exactSocial = needsExactSocial(metadata)
  return {
    title: { absolute: title },
    description: description ?? null,
    alternates: {
      canonical: canonical ?? null,
      languages: Object.fromEntries(alternates.map(({ language, url }) => [language, url])),
    },
    robots: metadataRobots(metadata.robots) || null,
    openGraph:
      openGraph && !exactSocial
        ? {
            type: openGraph.type,
            title: { absolute: openGraph.title },
            description: openGraph.description,
            url: openGraph.url,
            siteName: openGraph.siteName,
            locale: openGraph.locale,
            alternateLocale: openGraph.alternateLocales && [...openGraph.alternateLocales],
            images: openGraph.image ? [openGraph.image] : [],
          }
        : null,
    twitter:
      twitter && !exactSocial
        ? {
            card: twitter.card,
            title: { absolute: twitter.title },
            description: twitter.description,
            site: twitter.site,
            creator: twitter.creator,
            images: twitter.image ? [twitter.image] : [],
          }
        : null,
  }
}

/** Render JSON-LD and social fields that require exact output from an App Router page. */
export function DocsMetadata({ metadata }: { metadata?: ResolvedMetadata }) {
  if (!metadata) return null
  const exactSocial = needsExactSocial(metadata)
  return renderMetadataHead(
    metadataHead(metadata).filter(
      (entry) =>
        entry.tag === "script" ||
        (exactSocial &&
          entry.tag === "meta" &&
          (entry.attributes.property?.startsWith("og:") ||
            entry.attributes.name?.startsWith("twitter:"))),
    ),
  )
}
