import { createElement as el } from "react"
import type { DocsLayoutProps } from "@docs-sdk-dev/react/theme"
import { referenceModel, type ReferenceEntry } from "./reference-model.ts"

export function referenceLayout(sidebar: boolean, entry: ReferenceEntry) {
  return (props: DocsLayoutProps) => {
    const model = referenceModel(props, sidebar, entry)
    const { regions } = props
    return el(
      "div",
      { "data-docs-reference": "" },
      regions.header(),
      el(
        "div",
        { "data-docs-layout": "", "data-reference-grid": "" },
        model.sidebar &&
          el(
            "details",
            { open: true, "data-reference-nav": "" },
            el("summary", null, model.navigation),
            el("div", null, regions.navigation()),
          ),
        model.rows.length > 0 &&
          el(
            "details",
            { open: true, "data-reference-index": "" },
            el("summary", null, model.index),
            el(
              "div",
              null,
              el("div", { "data-reference-title": "" }, model.title),
              el(
                "label",
                { "data-reference-filter": "", hidden: true },
                el("input", {
                  type: "search",
                  "aria-label": model.filter,
                  placeholder: model.filter,
                }),
                el("span", null, model.rows.length),
              ),
              el(
                "nav",
                { "data-slot": "docs-outline", "aria-label": model.index },
                el(
                  "div",
                  { "data-docs-toc": "" },
                  model.rows.map((row) =>
                    el(
                      "a",
                      {
                        key: row.href,
                        href: row.href,
                        "data-reference-depth": row.level,
                        hidden: row.hidden,
                        title: row.text,
                      },
                      el("span", null, row.label),
                      row.detail && el("small", null, row.detail),
                    ),
                  ),
                ),
                el("p", { "data-reference-empty": model.empty, role: "status" }),
              ),
            ),
          ),
        regions.article(),
      ),
    )
  }
}
