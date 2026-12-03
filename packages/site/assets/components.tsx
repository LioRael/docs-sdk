import { readClientLabels, fill } from "@docs-sdk-dev/web/labels"
import { render } from "@solidjs/web"
import { createSignal } from "solid-js"
import { mountContentIslands, type IslandLoader } from "@docs-sdk-dev/solid/islands"
import { mountedIslandResource, type IslandScheduling } from "./island-plan.ts"
import components from "virtual:docs-components"

const registry: Record<string, IslandLoader> = Object.fromEntries(Object.entries(components).map(([name, island]) =>
  [name, async () => {
    const [{ default: Component }, runtime] = await Promise.all([island.load(), island.framework ? island.runtime() : undefined])
    if (!Component) throw new Error("The declared component export is missing: " + name)
    return ({ host, props, children, inline, context, bindings }) => {
      const inputs: Record<string, unknown> = { ...props, ...(context && {docsContext: context}) }
      const listeners: (() => void)[] = []
      for (const [prop, binding] of Object.entries(bindings ?? {})) {
        if (!context && !binding.writable) continue
        if (!context) throw new Error("Missing context grant for " + name)
        inputs[prop] = context.get(binding.key)
        if (binding.writable) {
          const onChange = "on" + prop.charAt(0).toUpperCase() + prop.slice(1) + "Change"
          inputs[onChange] = (value: import("@docs-sdk-dev/reader/content-schema").JsonValue) => context.set(binding.key, value)
        }
      }
      const [values, setValues] = createSignal(inputs)
      const instance = runtime ? runtime.mount(Component, inputs, [...children], host, inline) : undefined
      const dispose = instance ?? render(() => <Component {...values()}>{children.length ? [...children] : undefined}</Component>, host)
      try {
        if (context) for (const [prop, binding] of Object.entries(bindings ?? {}))
          listeners.push(context.subscribe(binding.key, value => {
            const next = { ...values(), [prop]: value }
            setValues(next)
            instance?.update(next)
          }))
      } catch (error) { dispose(); for (const stop of listeners) stop(); throw error }
      return () => { for (const stop of listeners) stop(); dispose() }
    }
  }] as [string, IslandLoader]))

export function mount(signal: AbortSignal, root: ParentNode = document, context?: import("./context-bridge.ts").IslandContext, scheduling?: IslandScheduling, custom?: Readonly<Record<string, IslandLoader>>) {
  const entries = custom ? { ...registry } : registry
  if (custom) for (const [name, loader] of Object.entries(custom)) {
    if (!Object.hasOwn(registry, name) || !loader.hydration) continue
    entries[name] = Object.assign((() => registry[name]!()) as IslandLoader, { hydration: loader.hydration })
  }
  mountContentIslands(root, entries, { signal, preloader: scheduling?.preloader,
    resources: scheduling && (name => Object.hasOwn(scheduling.resources.components, name)
      ? mountedIslandResource(document.documentElement.dataset.docsRoot ?? "/", scheduling.resources.components[name]!) : undefined), context: context && (name => context(name,undefined,signal)), agentConfirmation: name => name, activateLabel: name => fill(readClientLabels().activateComponent, { name }), onError: (error, name) => console.error(`Could not load the ${name} component; showing its text.`, error) })
}
