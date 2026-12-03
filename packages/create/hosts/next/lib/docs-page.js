import Link from "next/link"
import { IslandNavigationLink } from "@docs-sdk-dev/next/client"
import { notFound } from "next/navigation"
import { hasPackageIslands } from "@docs-sdk-dev/core"
import { PackageIslands } from "../.docs-sdk/package-islands.mjs"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"
export { docs } from "./docs.js"

export function renderDocsPage(page) {
  if (!page) notFound()
  return (
    <DocsPage
      page={page}
      siteTitle="{{name}}"
      link={(props) =>
        props.rel === "next" ? (
          <IslandNavigationLink {...props} endpoint="/api/island-preloads" />
        ) : (
          <Link {...props} />
        )
      }
      islands={hasPackageIslands(page.document) ? <PackageIslands /> : undefined}
      search={<SearchDialog endpoint="/api/search" />}
      footer={
        <footer className="site-footer" data-slot="docs-footer">
          <div className="appearance footer-appearance">
            <ThemeSwitcher />
          </div>
        </footer>
      }
    />
  )
}
