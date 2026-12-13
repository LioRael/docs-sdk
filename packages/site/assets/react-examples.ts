import { exampleData } from "./example-data.ts"
import { createElement } from "react"
import { createRoot } from "react-dom/client"
import { exampleModuleKey, type ContentScope } from "@docs-sdk-dev/core"
import { resolveContext } from "@docs-sdk-dev/reader"
import { variantContextKeys, type IslandContext } from "@docs-sdk-dev/web/context-bridge"
import { createPlaygroundGroup, createPlaygroundStore } from "@docs-sdk-dev/web/playground"
import { resourceIsland, resourcePreviewUrl } from "@docs-sdk-dev/web/resource-preview"
import { fill, readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { observeExampleContext } from "./example-context.ts"
import {
  exampleChoices,
  moduleSources,
  retireExamplePreview,
  type WebVariant,
} from "./example-runtime.ts"
import { componentRegistry } from "./react-islands.ts"
import { Picker, Workspace, type Slots } from "./react-preview.tsx"
import "@docs-sdk-dev/web/preview.css"

export function mountExamples(signal: AbortSignal, bridge?: IslandContext, slots?: Slots) {
  if (signal.aborted) return
  const group = createPlaygroundGroup()
  const labels = readClientLabels()
  const url = resourcePreviewUrl(document.documentElement.dataset.docsRoot ?? "/")
  for (const host of document.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    if (host.closest("[data-docs-react-native]")) continue
    const { docsExampleName: name, docsExample: source } = host.dataset
    if (!name || !source) continue
    retireExamplePreview(host, signal)
    const initial = exampleData<Record<string, string>>(host.dataset.docsExampleContext) ?? {}
    const scope = exampleData<ContentScope>(host.dataset.docsExampleScope)
    const identity = {
      section: host.closest<HTMLElement>("[data-docs-context-section]")?.dataset.docsContextSection,
      example: name,
    }
    const variants: WebVariant[] = exampleData<WebVariant[]>(host.dataset.docsExampleVariants) ?? [
      {
        id: name,
        source,
        context: initial,
        island: host.dataset.docsExampleIsland,
        export: host.dataset.docsExampleExport,
        controls: exampleData<WebVariant["controls"]>(host.dataset.docsControls),
        preview: exampleData<WebVariant["preview"]>(host.dataset.docsExamplePreview),
        files: exampleData<WebVariant["files"]>(host.dataset.docsExampleFiles),
        setup: exampleData<WebVariant["setup"]>(host.dataset.docsExampleSetup),
      },
    ]
    const fallback = host.parentElement?.querySelector<HTMLElement>(
      ":scope > [data-docs-example-fallback]",
    )
    const original = resolveContext(variants, initial)
    const originalHtml = fallback?.innerHTML
    const axis = variants.find((v) => v.preview?.localDimension)?.preview?.localDimension
    const dimension = axis && !scope?.locked?.includes(axis) ? axis : undefined
    const root = createRoot(host)
    const picker = dimension ? document.createElement("div") : undefined
    if (picker) {
      picker.className = "playground-dimension"
      host.before(picker)
    }
    const menu = picker && createRoot(picker)
    let local: string | undefined
    let current: WebVariant | undefined
    let lifetime: AbortController | undefined
    let revision = 0
    signal.addEventListener(
      "abort",
      () => {
        lifetime?.abort()
        root.unmount()
        menu?.unmount()
        picker?.remove()
        if (fallback) {
          fallback.hidden = false
          fallback.innerHTML = originalHtml ?? ""
        }
      },
      { once: true },
    )
    function refresh(inherited: Record<string, string>) {
      const context = host.dataset.docsExampleVariants ? { ...initial, ...inherited } : inherited
      if (dimension && menu) {
        const choices = exampleChoices(variants, dimension, context)
        if (local && !choices.items.some((i) => i.value === local)) local = undefined
        menu.render(
          choices.items.length > 1
            ? createElement(Picker, {
                ...choices,
                value: local ?? context[dimension],
                select(value) {
                  if (signal.aborted) return
                  local = value
                  refresh(inherited)
                },
              })
            : null,
        )
      }
      const selected = resolveContext(
        variants,
        dimension && local ? { ...context, [dimension]: local } : context,
      )
      const next = selected.status === "exact" ? selected.value : undefined
      if (lifetime && next === current) return
      current = next
      lifetime?.abort()
      lifetime = new AbortController()
      revision++
      const active = lifetime.signal
      const same = original.status === "exact" && next === original.value
      if (!same)
        host.parentElement?.querySelector(":scope > [data-docs-example-prerender]")?.remove()
      if (fallback) {
        const html = same
          ? originalHtml
          : (next?.fallbackHtml ?? host.dataset.docsExampleGroupFallback)
        if (html !== undefined && html !== fallback.innerHTML) fallback.innerHTML = html
        fallback.hidden = html === undefined
      }
      if (!next) {
        const required = Object.entries(initial)
          .map(([key, value]) => key + "=" + value)
          .join(", ")
        root.render(
          createElement(
            "p",
            { role: "status", "data-docs-example-settled": "" },
            host.dataset.docsExampleVariants
              ? selected.status === "ambiguous"
                ? "Ambiguous example for this context."
                : "Example unavailable for this context."
              : required
                ? fill(labels.exampleRequires, { context: required })
                : labels.exampleSourceFailed,
          ),
        )
        return
      }
      const placement =
        dimension && local ? { ...scope, values: { ...scope?.values, [dimension]: local } } : scope
      const key = next.island ?? exampleModuleKey(next)
      const resource = next.resource
      const load = resource
        ? resourceIsland(resource, url)
        : Object.hasOwn(componentRegistry, key)
          ? componentRegistry[key]
          : undefined
      const files = resource
        ? [
            {
              file: next.source,
              async load(signal: AbortSignal) {
                const response = await fetch(url(resource.source), { signal })
                if (!response.ok) throw new Error("Source unavailable")
                return response.text()
              },
            },
          ]
        : moduleSources(next.files ?? (host.dataset.docsExampleVariants ? [next.source] : []))
      const store =
        next.controls && next.preview?.group
          ? group(next.preview.group, next.controls)
          : createPlaygroundStore(() => next.controls)
      root.render(
        createElement(Workspace, {
          key: revision,
          host,
          variant: next,
          files,
          slots,
          store,
          load,
          context: bridge?.(next.id, placement, active, identity),
        }),
      )
    }
    observeExampleContext(variantContextKeys(variants), bridge, signal, refresh, {
      identity,
      placement: scope,
    })
  }
}
