import { exampleData } from "./example-data.ts"
import { resolveContext } from "@docs-sdk-dev/reader"
import type { ExampleModule, ExampleVariant, ContentScope } from "@docs-sdk-dev/core"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { createContextBridge, type ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
export function selectExample(
  example: ExampleModule,
  variants: readonly ExampleVariant[] | undefined,
  context: Record<string, string>,
) {
  if (!variants)
    return !example.context ||
      resolveContext([{ context: example.context }], context).status === "exact"
      ? example
      : undefined
  const selected = resolveContext(variants, context)
  return selected.status === "exact" ? selected.value : undefined
}
export function renderInitialExample(
  site: SitePageRenderInput["site"],
  snapshot: ContextSnapshot | undefined,
  defaultExamplePreview: (
    example: ExampleModule,
    context?: ContextController,
  ) => string | undefined,
  example: ExampleModule,
  context: Record<string, string>,
  placement?: ContentScope,
) {
  const contract = site.context
  const grant =
    contract && Object.hasOwn(contract.grants, example.id) && contract.grants[example.id]
  if (!contract || !grant) return defaultExamplePreview(example)
  const lifetime = new AbortController()
  try {
    const { bridge } = createContextBridge(
      { ...contract, grants: { [example.id]: { ...grant, write: [] } } },
      { signal: lifetime.signal, values: snapshot?.values, requested: context },
    )
    return defaultExamplePreview(example, bridge(example.id, placement, lifetime.signal))
  } catch {
    return undefined
  } finally {
    lifetime.abort()
  }
}
export function readExample(attributes: Record<string, string>, reading: Record<string, string>) {
  const id = attributes["data-docs-example-name"]
  const source = attributes["data-docs-example"]
  if (!id || !source) return
  const declared =
    exampleData<Record<string, string>>(attributes["data-docs-example-context"]) ?? {}
  const variants = exampleData<ExampleVariant[]>(attributes["data-docs-example-variants"])
  const context = variants ? { ...reading, ...declared } : reading
  const framework = attributes["data-docs-example-framework"] as ExampleModule["framework"]
  const example = selectExample(
    {
      id,
      source,
      framework,
      export: attributes["data-docs-example-export"],
      serverPreview: attributes["data-docs-example-server-preview"] === "off" ? false : undefined,
      context: variants ? undefined : declared,
      controls: exampleData<ExampleModule["controls"]>(attributes["data-docs-controls"]),
      files: exampleData<ExampleModule["files"]>(attributes["data-docs-example-files"]),
      preview: attributes["data-docs-example-preview"]
        ? (JSON.parse(attributes["data-docs-example-preview"]) as ExampleModule["preview"])
        : undefined,
      setup: exampleData<ExampleModule["setup"]>(attributes["data-docs-example-setup"]),
    },
    variants,
    context,
  )
  if (!example) return
  return {
    id,
    example,
    context,
    placement: exampleData<ContentScope>(attributes["data-docs-example-scope"]),
    hasCode: !!(variants || example.files?.length || example.setup),
  }
}
