import type { ContentScope } from "@docs-sdk-dev/core"
import type { ContextScopeIdentity } from "@docs-sdk-dev/core/context"
import type { IslandContext } from "@docs-sdk-dev/web/context-bridge"
import { pageContext, watchPackageManager } from "./package-manager.ts"

export function observeExampleContext(
  ids: readonly string[],
  bridge: IslandContext | undefined,
  signal: AbortSignal,
  publish: (context: Record<string, string>) => void,
  placement?: {
    identity?: ContextScopeIdentity
    placement?: ContentScope
  },
) {
  let values: Record<string, string> = {}
  const refresh = () => publish({ ...pageContext(), ...placement?.placement?.values, ...values })
  if (bridge?.observeSelectors) {
    const stop = bridge.observeSelectors(
      ids,
      (next) => {
        values = next
        refresh()
      },
      placement,
    )
    signal.addEventListener("abort", stop, { once: true })
  } else refresh()
  watchPackageManager(refresh, signal)
}
