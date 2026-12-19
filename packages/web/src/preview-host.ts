import type { ExampleAsset, ExampleModule } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { createPlaygroundStore } from "./playground.js"
import { renderIslandPreview } from "./island-preview.js"
import { exampleModuleKey, webExampleVariants } from "@docs-sdk-dev/core/internal/reading"
export function previewHostAttributes(example: ExampleAsset, snapshotOnly = false) {
  const variants = webExampleVariants(example.variants)
  return {
    "data-docs-example-framework": example.framework,
    "data-docs-example-server-preview": example.serverPreview === false ? "off" : undefined,
    "data-docs-example-island": example.framework && exampleModuleKey(example),
    "data-docs-example-group-fallback": snapshotOnly ? undefined : example.groupFallbackHtml,
    "data-docs-example-scope": example.contextScope && JSON.stringify(example.contextScope),
    "data-docs-example-variants":
      variants &&
      JSON.stringify(
        snapshotOnly
          ? variants.map(({ fallbackHtml: _, markdown: _markdown, ...rest }) => rest)
          : variants,
      ),
    "data-docs-example-context": JSON.stringify(example.projectionContext ?? example.context),
    "data-docs-preload": example.preload,
    "data-docs-example": example.source,
    "data-docs-example-name": example.id,
    "data-docs-example-export": example.export,
    "data-docs-example-preview": example.preview && JSON.stringify(example.preview),
    "data-docs-example-theme": !example.preview?.isolated ? example.preview?.theme : undefined,
    "data-docs-example-setup": example.setup && JSON.stringify(example.setup),
    "data-docs-example-files":
      !example.variants && example.files ? JSON.stringify(example.files) : undefined,
    "data-docs-controls": example.controls ? JSON.stringify(example.controls) : undefined,
  }
}

export function renderExamplePreview(
  example: ExampleModule,
  modules: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  options: {
    context?: ContextController
    renderSolid?(component: unknown, props: Record<string, unknown>): string
    renderReact?(component: unknown, props: Record<string, unknown>): string
  } = {},
) {
  if (example.resource || example.serverPreview === false) return
  if (example.framework && example.framework !== "react") return
  const file = example.controls?.source ?? example.source
  const symbol = example.controls?.export ?? example.export ?? "default"
  const module = Object.hasOwn(modules, file) ? modules[file] : undefined
  const component = module && Object.hasOwn(module, symbol) ? module[symbol] : undefined
  if (typeof component !== "function") return

  const values = createPlaygroundStore(() => example.controls).serverSnapshot()
  const props = { ...example.controls?.fixed, ...values }
  const preview = renderIslandPreview({
    adapter: example.id,
    revision: "1",
    render: () =>
      example.framework === "react"
        ? options.renderReact?.(component, {
            ...JSON.parse(JSON.stringify(props)),
            docsContext: options.context,
          })
        : options.renderSolid?.(component, { ...props, docsContext: options.context }),
  })
  return preview && "html" in preview ? preview.html : undefined
}
