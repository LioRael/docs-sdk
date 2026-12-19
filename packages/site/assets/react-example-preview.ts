import { createElement as element } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ReactInstallation } from "./react-installation.tsx"
import { exampleModuleKey } from "@docs-sdk-dev/core"
import { renderExamplePreview } from "@docs-sdk-dev/web/internal/preview-host"
import type { ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import modules, { renderReact, renderSolid } from "virtual:docs-example-previews"
import { readExample, renderInitialExample } from "./example-server.ts"
import { prepareExampleFrames } from "./render-html.ts"
import type { resolvePageState } from "./render-page-state.ts"

export function prepareReactExamples(
  markup: string,
  assets: SitePageRenderInput["assets"],
  site: SitePageRenderInput["site"],
  reading: Record<string, string>,
  labels: ReturnType<typeof resolvePageState>["labels"],
  snapshot?: ContextSnapshot,
) {
  if (!assets.script || site.auth?.dynamic) return markup
  const styles = new Set<string>()
  let count = 0
  function installationAnchor() {
    let anchor: string
    do {
      count++
      anchor = count === 1 ? "installation" : "installation-" + count
    } while (markup.includes('id="' + anchor + '"'))
    return anchor
  }
  const page = prepareExampleFrames(markup, labels.exampleLoading, (attributes) => {
    const selected = readExample(attributes, reading)
    if (!selected) return
    const { example, context, placement, hasCode } = selected
    const anchor = example.setup && installationAnchor()
    const after = example.setup
      ? renderToStaticMarkup(
          element(
            "section",
            { "data-docs-example-installation": anchor },
            element(ReactInstallation, {
              setup: example.setup,
              labels,
              anchor,
              manager: context.packageManager,
              linkHeading:
                markup.includes("data-docs-islands-theme=") &&
                assets.theme?.chrome?.headingAnchors !== "off",
            }),
          ),
          { identifierPrefix: anchor },
        )
      : undefined
    if (example.preview?.isolated || example.preview?.layout === "code") return { frame: "", after }
    const html = renderInitialExample(
      site,
      snapshot,
      (item, controller) =>
        renderExamplePreview(item, modules, { context: controller, renderReact, renderSolid }),
      example,
      context,
      placement,
    )
    if (!html) return { frame: "", after }
    const resources = assets.islandResources
    const resource =
      resources?.components[exampleModuleKey(example)] ??
      resources?.examples[example.controls?.source ?? example.source]
    for (const asset of resource?.files ?? [])
      if (asset.kind === "style") styles.add("/" + asset.href)
    const tabs = hasCode && (!example.preview?.layout || example.preview.layout === "tabs")
    const controls = example.controls?.props.length || example.controls?.trace
    return {
      after,
      frame: renderToStaticMarkup(
        element(
          "div",
          { "data-docs-example-prerender": "", inert: true, "aria-hidden": true },
          tabs || controls
            ? element(
                "div",
                { className: "playground-toolbar" },
                tabs &&
                  element(
                    "div",
                    { className: "playground-views" },
                    element(
                      "span",
                      { className: "docs-frame-tab", "data-selected": "" },
                      labels.examplePreview,
                    ),
                    element("span", { className: "docs-frame-tab" }, labels.exampleCode),
                  ),
                controls
                  ? element(
                      "div",
                      { className: "playground-editor-actions" },
                      element("span", { className: "playground-tool" }, labels.props),
                      example.controls?.trace &&
                        element("span", { className: "playground-tool" }, labels.exampleTrace),
                    )
                  : null,
              )
            : null,
          element(
            "div",
            { className: "example-body" },
            element("div", {
              "data-docs-style-isolate": example.preview?.theme === "inherit" ? undefined : "",
              style: { display: "contents" },
              dangerouslySetInnerHTML: { __html: html },
            }),
          ),
        ),
      ),
    }
  })
  return styles.size
    ? page.replace(
        "</head>",
        () =>
          Array.from(styles, (href) =>
            renderToStaticMarkup(
              element("link", { rel: "stylesheet", href, "data-docs-example-style": "" }),
            ),
          ).join("") + "</head>",
      )
    : page
}
