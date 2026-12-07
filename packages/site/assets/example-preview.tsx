import type { ContextController } from "@docs-sdk-dev/core/context"
import type { ExampleModule } from "@docs-sdk-dev/core"
import { renderExamplePreview } from "@docs-sdk-dev/solid/render"
import modules, { renderReact } from "virtual:docs-example-previews"

export function defaultExamplePreview(example: ExampleModule, docsContext?: ContextController) {
  return renderExamplePreview(example, modules, { context: docsContext, renderReact })
}
