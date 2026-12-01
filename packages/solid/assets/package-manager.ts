import { sharedPageContext } from "@docs-sdk-dev/core/document-reader"
export const managerChange = "docs-package-manager-change"

export function packageManager(url = new URL(location.href)) {
  const fixed = document.querySelector<HTMLElement>("main[data-docs-edition-manager]")?.dataset.docsEditionManager
  return sharedPageContext(fixed ? { packageManager: fixed } : {}, url.searchParams.get("pm")).packageManager
}

export function selectPackageManager(value: string) {
  if (value === packageManager() || !sharedPageContext({}, value).packageManager) return
  const url = new URL(location.href)
  url.searchParams.set("pm", value)
  history.replaceState(history.state, "", url.href)
  window.dispatchEvent(new Event(managerChange))
}

export function watchPackageManager(listener: () => void, signal: AbortSignal) {
  window.addEventListener(managerChange, listener, { signal })
  window.addEventListener("popstate", listener, { signal })
}

export function withPackageManager(href: string) {
  const manager = packageManager()
  if (!manager) return href
  const url = new URL(href, location.href)
  const root = document.documentElement.dataset.docsRoot ?? "/"
  if (url.origin === location.origin && url.pathname.startsWith(root) && url.pathname.endsWith("/") && !url.searchParams.has("pm"))
    url.searchParams.set("pm", manager)
  return url.href
}
