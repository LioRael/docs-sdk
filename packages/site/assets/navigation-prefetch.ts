import type { IslandResource, createIslandPreloader } from "@docs-sdk-dev/web/islands"
import type { mountedIslandResource } from "./island-plan.ts"

export function watchNextResources(
  signal: AbortSignal,
  schedule: () => Promise<
    | {
        plan: { mountedIslandResource: typeof mountedIslandResource }
        preloader: ReturnType<typeof createIslandPreloader>
      }
    | undefined
  >,
  report: (error: unknown) => void,
) {
  const next = document.querySelector<HTMLAnchorElement>("a[data-docs-prefetch]")
  const raw = next?.dataset.docsPrefetch
  if (!raw) return
  const warm = () => {
    void schedule()
      .then((setup) => {
        if (!setup || signal.aborted) return
        const resource = setup.plan.mountedIslandResource(
          document.documentElement.dataset.docsRoot ?? "/",
          JSON.parse(raw) as IslandResource,
        )
        setup.preloader.preload(resource, "navigation")
      })
      .catch(report)
  }
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[rel="next"]')) {
    if (anchor.href !== next.href) continue
    for (const event of ["pointerenter", "focusin", "touchstart"])
      anchor.addEventListener(event, warm, { signal, passive: true })
    if (anchor.matches(":hover, :focus-within")) warm()
  }
}
