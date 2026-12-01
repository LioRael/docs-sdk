import { sharedPageContext } from "@docs-sdk-dev/core/document-reader"

export const managerChange = "docs-package-manager-change"

function edition(page: Document) {
  const value = page.querySelector<HTMLElement>("main[data-docs-edition]")?.dataset.docsEdition
  return value ? JSON.parse(value) as Record<string, string> : {}
}

export function pageContext(url = new URL(location.href)) {
  return sharedPageContext(edition(document), url.searchParams.get("pm"), url.searchParams)
}

export function packageManager() {
  return pageContext().packageManager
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

export function withPageContext(href: string, context = pageContext()) {
  if (!Object.keys(context).length) return href
  const url = new URL(href, location.href)
  const root = document.documentElement.dataset.docsRoot ?? "/"
  if (url.origin === location.origin && url.pathname.startsWith(root) && url.pathname.endsWith("/")) {
    for (const [dimension, value] of Object.entries(context)) {
      const key = dimension === "packageManager" ? "pm" : "ctx." + dimension
      if (!url.searchParams.has(key)) url.searchParams.set(key, value)
    }
  }
  return url.href
}

export function canonicalContextUrl(url: URL, page: Document) {
  for (const dimension of Object.keys(edition(page))) url.searchParams.delete(dimension === "packageManager" ? "pm" : "ctx." + dimension)
  return url
}
