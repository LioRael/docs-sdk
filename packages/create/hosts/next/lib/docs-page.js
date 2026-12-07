import Link from "next/link"
import { IslandNavigationLink } from "@docs-sdk-dev/next/client"
import { notFound } from "next/navigation"
import { hasPackageIslands } from "@docs-sdk-dev/core"
import { PackageIslands } from "../.docs-sdk/package-islands.mjs"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { DocsMetadata } from "@docs-sdk-dev/next/server"
import { SearchDialog } from "@docs-sdk-dev/react/search-dialog"
import { ThemeSwitcher } from "@docs-sdk-dev/react/appearance"
import theme from "../site/theme.mjs"
export { docs } from "./docs.js"

export function renderDocsPage(page) {
  if (!page) notFound()
  return (
    <>
      <DocsMetadata metadata={page.metadata} />
      <DocsPage
        page={page}
        theme={theme}
        siteTitle="{{name}}"
        link={(props) =>
          props.rel === "next" ? (
            <IslandNavigationLink
              {...props}
              endpoint={`${page.resourceBase ?? ""}/api/island-preloads`}
            />
          ) : (
            <Link {...props} />
          )
        }
        islands={hasPackageIslands(page.document) ? <PackageIslands /> : undefined}
        search={
          <SearchDialog
            endpoint={`${page.resourceBase ?? ""}/api/search`}
            basePath={page.resourceBase}
          />
        }
        footer={
          <footer className="site-footer" data-slot="docs-footer">
            <div className="appearance footer-appearance">
              <ThemeSwitcher />
            </div>
          </footer>
        }
      />
    </>
  )
}
