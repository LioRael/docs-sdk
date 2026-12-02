import { readClientLabels, fill } from "./labels.ts"
import { render } from "@solidjs/web"
import { mountContentIslands, type IslandLoader } from "@docs-sdk-dev/solid/islands"
import components from "virtual:docs-components"

const registry: Record<string, IslandLoader> = Object.fromEntries(Object.entries(components).map(([name, island]) =>
  [name, async () => {
    const [{ default: Component }, runtime] = await Promise.all([island.load(), island.framework ? island.runtime() : undefined])
    if (!Component) throw new Error("The declared component export is missing: " + name)
    return ({ host, props, children, inline, context }) => {
      const inputs = context ? { ...props, docsContext: context } : props
      return runtime ? runtime.mount(Component, inputs, [...children], host, inline)
      : render(() => <Component {...inputs}>{children.length ? [...children] : undefined}</Component>, host)
    }
  }] as [string, IslandLoader]))

export function mount(signal: AbortSignal, root: ParentNode = document, context?: import("./context-bridge.ts").IslandContext) {
  mountContentIslands(root, registry, { signal, context, agentConfirmation: name => name, activateLabel: name => fill(readClientLabels().activateComponent, { name }), onError: (error, name) => console.error(`Could not load the ${name} component; showing its text.`, error) })
}
