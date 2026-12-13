import { watchPackageManager, type scoped } from "./package-manager.ts"

export function watchVisibility(context: NonNullable<typeof scoped>, signal: AbortSignal) {
  for (const item of document.querySelectorAll<HTMLElement>("[data-docs-visible-when]")) {
    const matches = Object.entries(
      JSON.parse(item.dataset.docsVisibleWhen!) as Record<string, string>,
    )
    const update = () => {
      const values = context.current()?.state.effective
      item.hidden = matches.some(([key, value]) => values?.[key] !== value)
    }
    update()
    watchPackageManager(update, signal)
  }
}
