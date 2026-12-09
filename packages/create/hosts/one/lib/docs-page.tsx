import { Head, Link, type Href } from "one"
import { hasPackageIslands } from "@docs-sdk-dev/core"
import { docsPage, type DocsLoaderData } from "@docs-sdk-dev/one/client"
import {
  PreparedDocsPage,
  renderMetadataHead,
  type DocsLink,
  type NativePageModule,
} from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/search-dialog"
import { ThemeSwitcher } from "@docs-sdk-dev/react/appearance"
import { PackageIslands } from "../.docs-sdk/package-islands.mjs"
import theme from "../site/theme"

const link: DocsLink = ({ href, ...props }) => <Link {...props} href={href as Href} />

export function DocsRoute({
  data,
  native,
}: {
  data: DocsLoaderData | null
  native?: NativePageModule
}) {
  if (!data) return <main>Document not found</main>
  const { page, head } = docsPage(data)
  const base = page.resourceBase ?? ""
  return (
    <>
      <Head>{renderMetadataHead(head)}</Head>
      <PreparedDocsPage
        page={native ? { ...page, native } : page}
        theme={theme}
        siteTitle="{{name}}"
        link={link}
        islands={hasPackageIslands(page.document) ? <PackageIslands /> : undefined}
        search={<SearchDialog endpoint={`${base}/api/search`} basePath={base} />}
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
