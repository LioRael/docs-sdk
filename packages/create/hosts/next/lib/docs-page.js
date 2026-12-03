import Link from "next/link"
import { notFound } from "next/navigation"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/client"
export { docs } from "./docs.js"

export function renderDocsPage(page) {
  if (!page) notFound()
  return (
    <DocsPage
      page={page}
      siteTitle="{{name}}"
      link={Link}
      search={<SearchDialog endpoint="/api/search" />}
    />
  )
}
