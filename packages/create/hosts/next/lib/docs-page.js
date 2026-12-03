import Link from "next/link"
import { notFound } from "next/navigation"
import { hasPackageIslands } from "@docs-sdk-dev/core"
import { PackageIslands } from "../.docs-sdk/package-islands.mjs"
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
      islands={hasPackageIslands(page.document) ? <PackageIslands /> : undefined}
      search={<SearchDialog endpoint="/api/search" />}
    />
  )
}
