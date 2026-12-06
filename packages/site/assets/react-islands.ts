import { createElement } from "react"
import { createRoot } from "react-dom/client"
import { useIslands } from "@docs-sdk-dev/react/client"
import type { IslandContext } from "@docs-sdk-dev/web/context-bridge"
import { createComponentIslandLoader } from "@docs-sdk-dev/web/island-adapter"
import {
  createIslandPreloader,
  type IslandLoader,
  type IslandOptions,
} from "@docs-sdk-dev/web/islands"
import { readClientLabels, fill } from "@docs-sdk-dev/web/client-labels"
import { mountedIslandResource, readIslandResources } from "./island-plan.ts"
import modules from "virtual:docs-components"

export const componentRegistry: Readonly<Record<string, IslandLoader>> = Object.fromEntries(
  Object.entries(modules).map(([name, { load, runtime }]) => [
    name,
    createComponentIslandLoader(name, async () => (await load()).default as unknown, runtime),
  ]),
)

export function mountIslands(signal: AbortSignal, context?: IslandContext) {
  const surface = document.querySelector("[data-docs-page]")
  if (!surface || signal.aborted) return
  mountIslandSurface(surface, componentRegistry, signal, context)
}

export function mountIslandSurface(
  surface: Element,
  registry: Readonly<Record<string, IslandLoader>>,
  signal: AbortSignal,
  context?: IslandContext,
) {
  if (signal.aborted) return
  const host = surface.appendChild(document.createElement("span"))
  const root = createRoot(host)
  const scope = { current: surface }
  const inventory = readIslandResources(document)
  const options: Omit<IslandOptions, "signal"> = {
    contextValues: context?.contentValues,
    preloader: inventory && createIslandPreloader(document, { signal }),
    resources:
      inventory &&
      ((name) => {
        const resource = Object.hasOwn(inventory.components, name) && inventory.components[name]
        if (resource)
          return mountedIslandResource(document.documentElement.dataset.docsRoot ?? "/", resource)
      }),
    activateLabel: (name) => fill(readClientLabels().activateComponent, { name }),
    context:
      context &&
      ((name: string, wrapper: HTMLElement, lifetime: AbortSignal) =>
        context(name, undefined, lifetime, {
          section: wrapper.closest<HTMLElement>("[data-docs-context-section]")?.dataset
            .docsContextSection,
          example: wrapper.closest<HTMLElement>("[data-docs-example-name]")?.dataset
            .docsExampleName,
        })),
    onError: (error: unknown, name: string) =>
      console.error("Could not load the " + name + " component; showing its text.", error),
  }
  function Islands() {
    useIslands(scope, registry, options)
    return null
  }
  root.render(createElement(Islands))
  signal.addEventListener(
    "abort",
    () => {
      root.unmount()
      host.remove()
    },
    { once: true },
  )
}
