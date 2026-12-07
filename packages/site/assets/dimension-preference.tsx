import { mountDimensionPreference } from "@docs-sdk-dev/solid/dimension-picker"
import { watchPackageManager } from "./package-manager.ts"
import type { loadScopedContext } from "./scoped-context.ts"

export function mountPreference(
  host: HTMLElement,
  name: string,
  label: string,
  context: Awaited<ReturnType<typeof loadScopedContext>>,
  signal: AbortSignal,
) {
  mountDimensionPreference(
    host,
    {
      label,
      choices: () => context.choices(name),
      select: (value) => context.choose(name, value),
      subscribe: watchPackageManager,
    },
    signal,
  )
}
