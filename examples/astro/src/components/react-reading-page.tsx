/** @jsxImportSource react */
import type { ComponentProps } from "react"
import { DocsPage } from "@docs-sdk-dev/react/server"
import DocumentSession from "./react-document-session"
import { SearchDialog } from "@docs-sdk-dev/react/search-dialog"

type Page = ComponentProps<typeof DocsPage>["page"]

export default function ReadingPage({ page, staticSearch }: { page: Page; staticSearch: boolean }) {
  const base = page.basePath ?? ""
  return (
    <DocsPage
      page={page}
      siteTitle="Field guide"
      search={
        page.document.identity.id === "document-session" ? (
          <DocumentSession />
        ) : (
          <SearchDialog
            basePath={base}
            {...(staticSearch
              ? {
                  async search(query, signal, options) {
                    const [response, { createSearch }] = await Promise.all([
                      fetch(base + "/search-index.json", { signal }),
                      import("@docs-sdk-dev/reader/search"),
                    ])
                    if (!response.ok) throw new Error("Could not open the published search index.")
                    return createSearch(await response.json()).query(query, {
                      ...options,
                      limit: 10,
                    }).results
                  },
                }
              : { endpoint: base + "/search.json" })}
          />
        )
      }
    />
  )
}
