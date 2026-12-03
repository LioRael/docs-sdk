import type { ResourcePreview } from "@docs-sdk-dev/core"
import type { IslandLoader, IslandMount, IslandMountFunction } from "./island-adapter.js"

export function resourceIsland(
  resource: ResourcePreview,
  assetUrl: (path: string) => string,
  context?: (signal: AbortSignal) => IslandMount["context"],
): IslandLoader {
  return async () => {
    const entry = assetUrl(resource.entry)
    const module: Record<string, unknown> = await import(
      /* @vite-ignore */ /* webpackIgnore: true */ /* turbopackIgnore: true */ entry
    )
    const mount = module[resource.export]
    if (typeof mount !== "function")
      throw new Error("Missing resource preview export " + resource.export)
    return async (input: IslandMount) => {
      const { signal, host, portalRoot } = input
      signal.throwIfAborted()
      const styles = resource.css.map((path) => {
        const link = host.ownerDocument.createElement("link")
        link.rel = "stylesheet"
        link.href = assetUrl(path)
        ;(portalRoot ?? host.ownerDocument.head).append(link)
        return link
      })
      const remove = () => styles.forEach((link) => link.remove())
      try {
        const output = await (mount as IslandMountFunction)({
          ...input,
          context: context?.(signal) ?? input.context,
        })
        const instance = typeof output === "function" ? { dispose: output } : output
        if (!instance || typeof instance.dispose !== "function")
          throw new Error("Expected a disposable resource preview.")
        if (signal.aborted) {
          instance.dispose()
          signal.throwIfAborted()
        }
        return {
          ...(instance.update && { update: instance.update.bind(instance) }),
          dispose() {
            try {
              instance.dispose()
            } finally {
              remove()
            }
          },
        }
      } catch (error) {
        remove()
        throw error
      }
    }
  }
}
