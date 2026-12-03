import { createElement } from "react"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"

export function Page({ page, islands }) {
  return createElement(DocsPage, {
    page,
    siteTitle: "{{name}}",
    footer: createElement(
      "footer",
      { className: "site-footer", "data-slot": "docs-footer" },
      createElement(
        "div",
        { className: "appearance footer-appearance" },
        createElement(ThemeSwitcher),
      ),
    ),
    search: createElement(SearchDialog, { endpoint: "/_docs/search" }),
    islands,
  })
}
