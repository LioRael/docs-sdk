import { readClientLabels, fill } from "@docs-sdk-dev/web/internal/labels-runtime"
import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import {
  mountContentIslands,
  createComponentIslandLoader,
  type ComponentIslandRuntime,
  type IslandLoader,
} from "@docs-sdk-dev/solid/islands"
import { mountedIslandResource, type IslandScheduling } from "./island-plan.ts"
import components from "virtual:docs-components"

const solidRuntime: ComponentIslandRuntime = {
  mount(component, props, children, host) {
    const Component = component as import("solid-js").Component<Record<string, unknown>>
    const [values, setValues] = createSignal(props)
    const dispose = render(
      () => <Component {...values()}>{children.length ? children : undefined}</Component>,
      host,
    )
    return Object.assign(dispose, {
      update: (value: Record<string, unknown>) => setValues(() => value),
    })
  },
}

const registry: Record<string, IslandLoader> = Object.fromEntries(
  Object.entries(components).map(([name, island]) => [
    name,
    createComponentIslandLoader(
      name,
      async () => (await island.load()).default,
      island.framework ? island.runtime : async () => solidRuntime,
    ),
  ]),
)

export function mount(
  signal: AbortSignal,
  root: ParentNode = document,
  context?: import("./context-bridge.ts").IslandContext,
  scheduling?: IslandScheduling,
  custom?: Readonly<Record<string, IslandLoader>>,
  onError?: () => void,
) {
  const entries = custom ? { ...registry } : registry
  if (custom)
    for (const [name, loader] of Object.entries(custom)) {
      if (!Object.hasOwn(registry, name) || !loader.hydration) continue
      entries[name] = Object.assign((() => registry[name]!()) as IslandLoader, {
        hydration: loader.hydration,
      })
    }
  mountContentIslands(root, entries, {
    signal,
    preloader: scheduling?.preloader,
    resources:
      scheduling &&
      ((name) =>
        Object.hasOwn(scheduling.resources.components, name)
          ? mountedIslandResource(
              document.documentElement.dataset.docsRoot ?? "/",
              scheduling.resources.components[name]!,
            )
          : undefined),
    context:
      context &&
      ((name, wrapper, lifetime) =>
        context(name, undefined, lifetime, {
          section: wrapper.closest<HTMLElement>("[data-docs-context-section]")?.dataset
            .docsContextSection,
          example: wrapper.closest<HTMLElement>("[data-docs-example-name]")?.dataset
            .docsExampleName,
        })),
    agentConfirmation: (name) => name,
    activateLabel: (name) => fill(readClientLabels().activateComponent, { name }),
    onError: (error, name) => {
      onError?.()
      console.error(`Could not load the ${name} component; showing its text.`, error)
    },
  })
}
