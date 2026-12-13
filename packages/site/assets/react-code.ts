import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { Document } from "@docs-sdk-dev/core"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import type { ReactDocsTheme } from "@docs-sdk-dev/react/theme"
import { mergeRenderers } from "@docs-sdk-dev/web/renderers"
import renderMath from "virtual:docs-math"
import { codeFrameAttribute } from "@docs-sdk-dev/web/code-block"
import { frameCodeHtml, focusableCodeHtml, createSiteHighlighter } from "./highlight-html.ts"

export function prepareReactCode(
  document: Document,
  assets: SitePageRenderInput["assets"],
  theme: ReactDocsTheme,
  base: ReactDocsTheme,
) {
  const uiSdk = assets.theme?.skin !== "fumadocs"
  if (
    !document.sections.some((section) =>
      section.artifacts.some((artifact) => artifact.html.includes("<pre")),
    )
  )
    return { document, theme }
  const format = createSiteHighlighter(assets, renderMath, theme.annotateCode, base.annotateCode)

  // Planned content must keep its original byte offsets until React resolves nested renderers.
  // Generated reference fragments also ship without a plan, so format those directly.
  let planned = false
  const sections = document.sections.map((section) => ({
    ...section,
    artifacts: section.artifacts.map((artifact) => {
      if (!artifact.html.includes("<pre")) return artifact
      if (artifact.renderPlan?.length) {
        planned = true
        return artifact
      }
      const html = format(artifact.html, artifact.provenance[0]?.source, artifact.codeAnnotations)
      return {
        ...artifact,
        html: uiSdk ? frameCodeHtml(html) : html,
        codeAnnotations: undefined,
      }
    }),
  }))
  const renderers =
    planned &&
    mergeRenderers<ReactNode>(
      {
        codeBlock({ node, children, renderDefault, context }) {
          const figure = node.tag === "figure"
          const html = format(
            renderToStaticMarkup(figure ? children : renderDefault()),
            context.source?.source,
          )
          const frame = uiSdk && html.includes("<pre")
          return createElement(figure ? "figure" : "div", {
            [codeFrameAttribute]: frame ? "" : undefined,
            dangerouslySetInnerHTML: {
              __html: frame ? focusableCodeHtml(html, node.variant) : html,
            },
          })
        },
      },
      theme.renderers,
    )
  return {
    document: { ...document, sections },
    theme: renderers ? { ...theme, renderers } : theme,
  }
}
