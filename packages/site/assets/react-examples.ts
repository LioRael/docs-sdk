import { createElement, useLayoutEffect, useRef, type ComponentType } from "react"
import { createRoot } from "react-dom/client"
import { Playground } from "@docs-sdk-dev/react/client"
import type { ContentScope, ExampleVariant } from "@docs-sdk-dev/core"
import { resolveContext } from "@docs-sdk-dev/reader"
import { variantContextKeys, type IslandContext } from "@docs-sdk-dev/web/context-bridge"
import type { IslandInstance, IslandMount } from "@docs-sdk-dev/web/island-adapter"
import { resourceIsland } from "@docs-sdk-dev/web/resource-preview"
import { observeExampleContext } from "./example-context.ts"
import { componentRegistry, mountIslandSurface } from "./react-islands.ts"
import modules from "virtual:docs-examples"

type Variant = Omit<ExampleVariant, "markdown"> & { island?: string }

export function mountExamples(signal: AbortSignal, bridge?: IslandContext) {
  if (signal.aborted) return
  for (const host of document.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    if (host.closest("[data-docs-react-native]")) continue
    const { docsExampleName: name, docsExample: source } = host.dataset
    if (!name || !source) continue
    const initial = JSON.parse(host.dataset.docsExampleContext ?? "{}") as Record<string, string>
    const scope = JSON.parse(host.dataset.docsExampleScope ?? "null") as ContentScope | null
    const identity = {
      section: host.closest<HTMLElement>("[data-docs-context-section]")?.dataset.docsContextSection,
      example: name,
    }
    const variants: Variant[] = host.dataset.docsExampleVariants
      ? (JSON.parse(host.dataset.docsExampleVariants) as Variant[])
      : [
          {
            id: name,
            source,
            context: initial,
            island: host.dataset.docsExampleIsland,
            export: host.dataset.docsExampleExport,
            controls: host.dataset.docsControls
              ? (JSON.parse(host.dataset.docsControls) as Variant["controls"])
              : undefined,
          },
        ]
    const fallback = host.parentElement?.querySelector<HTMLElement>(
      ":scope > [data-docs-example-fallback]",
    )
    const original = resolveContext(variants, initial)
    const originalHtml = fallback?.innerHTML
    const mount = document.createElement("div")
    host.append(mount)
    let lifetime: AbortController | undefined
    let current: Variant | undefined
    signal.addEventListener(
      "abort",
      () => {
        lifetime?.abort()
        mount.remove()
      },
      { once: true },
    )
    observeExampleContext(
      variantContextKeys(variants),
      bridge,
      signal,
      (context) => {
        const selected = resolveContext(variants, { ...initial, ...context })
        const next = selected.status === "exact" ? selected.value : undefined
        if (lifetime && current === next) return
        current = next
        lifetime?.abort()
        lifetime = new AbortController()
        const { signal: active } = lifetime
        mount.replaceChildren()
        if (fallback) {
          const html =
            original.status === "exact" && next === original.value
              ? originalHtml
              : (next?.fallbackHtml ?? host.dataset.docsExampleGroupFallback)
          if (html !== undefined) fallback.innerHTML = html
          fallback.hidden = html === undefined
        }
        if (!next) return
        const local =
          bridge &&
          ((name: string, _: unknown, lifespan?: AbortSignal) =>
            bridge(name, scope ?? undefined, lifespan ?? active, identity))
        const assets = document.documentElement.dataset.docsRoot?.replace(/\/$/, "") ?? ""
        const resource =
          next.resource && resourceIsland(next.resource, (path) => assets + "/" + path)
        const registered =
          next.island && Object.hasOwn(componentRegistry, next.island)
            ? componentRegistry[next.island]
            : undefined
        if (resource || (registered && !next.controls)) {
          const component = resource ? next.resource!.id : next.island!
          const island = document.createElement("div")
          island.dataset.docsIsland = ""
          island.dataset.docsComponent = component
          if (next.preload) island.dataset.docsPreload = next.preload
          mount.append(island)
          mountIslandSurface(mount, { [component]: resource ?? registered! }, active, local)
          return
        }
        const path = next.controls?.source ?? next.source
        const load = Object.hasOwn(modules, path) ? modules[path] : undefined
        if (!load && !registered) return
        const component = async () => {
          if (registered) {
            const activate = await registered()
            return function Preview(input: Record<string, unknown>) {
              const props = input as IslandMount["props"]
              const host = useRef<HTMLDivElement>(null)
              const mounted = useRef<IslandInstance | undefined>(undefined)
              const current = useRef(props)
              useLayoutEffect(() => {
                current.current = props
                mounted.current?.update?.(props)
              }, [props])
              useLayoutEffect(() => {
                if (!host.current) return
                const lifetime = new AbortController()
                const signal = AbortSignal.any([active, lifetime.signal])
                void Promise.resolve(
                  activate({
                    context: local?.(next.id, undefined, signal),
                    signal,
                    host: host.current,
                    inline: false,
                    props: current.current,
                    children: [],
                  }),
                )
                  .then((instance) => {
                    const handle = typeof instance === "function" ? { dispose: instance } : instance
                    if (signal.aborted) handle.dispose()
                    else {
                      mounted.current = handle
                      mounted.current.update?.(current.current)
                    }
                  })
                  .catch((error: unknown) => {
                    if (!signal.aborted) console.error("Could not mount the example.", error)
                  })
                return () => {
                  lifetime.abort()
                  const handle = mounted.current
                  mounted.current = undefined
                  if (handle) queueMicrotask(() => handle.dispose())
                }
              }, [])
              return createElement("div", { ref: host })
            }
          }
          const module: unknown = await load?.()
          const exported = next.controls?.export ?? next.export ?? "default"
          if (!module || typeof module !== "object" || !Object.hasOwn(module, exported))
            throw new Error("Missing example export: " + exported)
          return (module as Record<string, ComponentType<Record<string, unknown>>>)[exported]!
        }
        const root = createRoot(mount)
        root.render(
          createElement(Playground, {
            name: next.id,
            inline: true,
            controls: next.controls ?? {
              source: path,
              export: next.export ?? "default",
              props: [],
            },
            load: component,
          }),
        )
        active.addEventListener("abort", () => root.unmount(), { once: true })
      },
      { identity, placement: scope ?? undefined },
    )
  }
}
