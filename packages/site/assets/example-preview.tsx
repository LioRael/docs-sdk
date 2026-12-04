import { createComponent, type Component } from "solid-js"
import { renderToString } from "@solidjs/web"
import type { ContextController } from "@docs-sdk-dev/core/context"
import type { ExampleModule } from "@docs-sdk-dev/core"
import { createPlaygroundStore } from "@docs-sdk-dev/web/playground"
import { renderIslandPreview } from "@docs-sdk-dev/web/island-preview"
import modules, { renderReact } from "virtual:docs-example-previews"

export function defaultExamplePreview(example: ExampleModule, docsContext?: ContextController) {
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
        ? renderReact?.(component, { ...JSON.parse(JSON.stringify(props)), docsContext })
        : renderToString(
            () =>
              createComponent(component as Component<Record<string, unknown>>, {
                ...props,
                docsContext,
              }),
            { noScripts: true },
          ),
  })
  return preview && "html" in preview ? preview.html : undefined
}
