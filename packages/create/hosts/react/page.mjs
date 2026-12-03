import { createElement } from "react"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/client"

export function Page({ page, islands }) {
  return createElement(DocsPage, {
    page,
    siteTitle: "{{name}}",
    search: createElement(SearchDialog, { endpoint: "/_docs/search" }),
    islands,
  })
}
