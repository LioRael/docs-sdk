import { headers } from "next/headers"
import { docs, renderDocsPage } from "./docs-page"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export function requestDocsPage(slug: readonly string[]) {
  async function pageRequest({ searchParams }: Props) {
    const url = new URL(
      "/" + slug.join("/"),
      process.env.DOCS_PUBLIC_ORIGIN ?? "http://localhost:3000",
    )
    for (const [key, values] of Object.entries(await searchParams))
      for (const value of Array.isArray(values) ? values : [values])
        if (value !== undefined) url.searchParams.append(key, value)
    return new Request(url, { headers: await headers() })
  }

  return {
    async metadata(props: Props) {
      return docs.getMetadataForRequest(slug, await pageRequest(props))
    },
    async Page(props: Props) {
      return renderDocsPage(await docs.getPageForRequest(slug, await pageRequest(props)))
    },
  }
}
