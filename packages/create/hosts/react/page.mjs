import { createElement } from "react"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"

export function Page({ page, islands }) {
  const base = page.resourceBase ?? ""
  return createElement(DocsPage, {
    page,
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
