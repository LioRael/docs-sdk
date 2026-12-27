import { createElement as el, Fragment } from "react"
import type { DocsLayoutProps } from "@docs-sdk-dev/react/theme"
import { referenceModel, type ReferenceEntry, type ReferenceConfig } from "./reference-model.ts"

export function referenceLayout(
  sidebar: boolean,
  entry: ReferenceEntry,
  configure: ReferenceConfig,
  switcher: import("react").ReactNode,
  islands: boolean,
) {
  return (props: DocsLayoutProps) => {
    const m = referenceModel(props, sidebar, entry, configure)
    const { regions } = props
    const metadata = el(
      Fragment,
      null,
      m.caption && el("a", { "data-reference-caption": "", href: m.home }, m.caption),
      m.version && el("span", { "data-reference-version": "" }, m.version),
    )
    const actions = el(
      Fragment,
      null,
      m.links?.length
        ? el(
            "nav",
            { "data-reference-shortcuts": m.shortcuts ? "" : undefined },
            m.links.map((link) =>
              el(
                "a",
                {
                  key: link.href,
                  href: link.href,
                  "aria-current": m.route === link.href ? "page" : undefined,
                },
                link.label,
              ),
            ),
          )
        : null,
      m.repository &&
        el("a", { "data-reference-repo": "", href: m.repository.href }, m.repository.label, " ↗"),
    )
    return el(
      "div",
      {
        "data-reference-search-index": m.searchIndex && JSON.stringify(m.searchIndex),
        "data-reference-search-label": m.searchIndex && m.search,
        "data-docs-reference": "",
        "data-reference-kind": m.kind,
        "data-reference-keywords": m.keywords?.join(" "),
      },
      m.custom
        ? el(
            "header",
            { className: islands ? "bar" : undefined, "data-reference-header": "" },
            el(
              "a",
              { "data-reference-brand": "", href: m.home },
              m.logo && el("img", { src: m.logo, width: 23, height: 26, alt: "" }),
              m.brand,
            ),
            switcher,
            metadata,
            regions.search(),
            actions,
          )
        : regions.header(),
      el(
        "div",
        {
          className: islands ? "layout" : undefined,
          "data-docs-layout": "",
          "data-reference-grid": "",
        },
        m.sidebar &&
          el(
            "details",
            { open: true, "data-reference-nav": "" },
            el("summary", { "aria-label": m.navigation }, m.moduleTitle),
            el(
              "div",
              null,
              m.modules
                ? el(
                    "nav",
                    { "aria-label": m.navigation },
                    m.groups.map((group) =>
                      el(
                        "section",
                        { key: group.label },
                        el("h2", null, group.label),
                        group.items.map((item) =>
                          el(
                            "a",
                            {
                              href: item.href,
                              key: item.href,
                              "aria-current": m.route === item.href ? "page" : undefined,
                            },
                            el("span", null, item.label),
                            item.count !== undefined && el("small", null, item.count),
                          ),
                        ),
                      ),
                    ),
                  )
                : regions.navigation(),
            ),
          ),
        m.rows.length > 0 &&
          el(
            "details",
            { open: true, "data-reference-index": "" },
            el("summary", null, m.index),
            el(
              "div",
              null,
              el(
                "div",
                { "data-reference-context": "" },
                el("div", { "data-reference-title": "" }, m.title),
                m.description && el("p", null, m.description),
                (!m.guide || m.rows.length > 5) &&
                  el(
                    "label",
                    { "data-reference-filter": "", hidden: true },
                    el("input", {
                      type: "search",
                      "aria-label": m.filter,
                      placeholder: m.filter,
                    }),
                    el("span", null, m.rows.length),
                  ),
              ),
              el(
                "nav",
                { "data-slot": "docs-outline", "aria-label": m.index },
                el(
                  "div",
                  { "data-docs-toc": "" },
                  m.rows.map((row) =>
                    el(
                      "a",
                      {
                        key: row.href,
                        href: row.href,
                        "data-reference-depth": row.level,
                        "data-reference-tone": row.tone,
                        hidden: row.hidden,
                        title: row.text,
                      },
                      el("span", null, row.label),
                      row.detail && el("small", null, row.detail),
                    ),
                  ),
                ),
                el("p", { "data-reference-empty": m.empty, role: "status" }),
              ),
            ),
          ),
        m.kind
          ? el(
              "main",
              { id: "main", tabIndex: -1, "data-reference-reader": "" },
              el("article", null, m.guide && el("h1", null, m.pageTitle), regions.content()),
            )
          : regions.article(),
      ),
    )
  }
}
