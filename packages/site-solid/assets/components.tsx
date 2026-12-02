import { readClientLabels, fill } from "./labels.ts"
import { render } from "@solidjs/web"
import { mountContentIslands, type IslandLoader } from "@docs-sdk-dev/solid/islands"
import components from "virtual:docs-components"

const registry: Record<string, IslandLoader> = Object.fromEntries(Object.entries(components).map(([name, island]) =>
  [name, async () => {
    const [{ default: Component }, runtime] = await Promise.all([island.load(), island.framework ? island.runtime() : undefined])
    return ({ host, props, children, inline }) => runtime ? runtime.mount(Component, props, [...children], host, inline)
      : render(() => <Component {...props}>{children.length ? [...children] : undefined}</Component>, host)
  }] as [string, IslandLoader]))

export function mount(signal: AbortSignal) {
  mountContentIslands(document, registry, { signal, agentConfirmation: name => name, activateLabel: name => fill(readClientLabels().activateComponent, { name }), onError: (error, name) => console.error(`Could not load the ${name} component; showing its text.`, error) })
}
