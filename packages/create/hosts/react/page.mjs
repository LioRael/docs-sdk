import { createElement } from "react"
import { PreparedDocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog } from "@docs-sdk-dev/react/search-dialog"
import { ThemeSwitcher } from "@docs-sdk-dev/react/appearance"
import theme from "./site/theme.mjs"

export function Page({ page, islands }) {
  const base = page.resourceBase ?? ""
  return createElement(PreparedDocsPage, {
    page,
    theme,
    siteTitle: "{{name}}",
    link: base
      ? ({ href, ...props }) =>
          createElement("a", {
            ...props,
            href: href.startsWith("/") && !href.startsWith("//") ? base + href : href,
          })
      : undefined,
    footer: createElement(
      "footer",
      { className: "site-footer", "data-slot": "docs-footer" },
      createElement(
        "div",
        { className: "appearance footer-appearance" },
        createElement(ThemeSwitcher),
      ),
    ),
    search: createElement(SearchDialog, { endpoint: `${base}/_docs/search`, basePath: base }),
    islands,
  })
}
