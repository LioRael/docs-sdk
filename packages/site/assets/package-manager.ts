import { sharedPageContext, type Manifest } from "@docs-sdk-dev/core/document-reader"

export let scoped:
  Awaited<ReturnType<typeof import("./scoped-context.ts").loadScopedContext>> | undefined
export async function loadDimensions() {
  if (document.querySelector("[data-docs-dimensions]"))
    scoped = await (await import("./scoped-context.ts")).loadScopedContext()
}

export const managerChange = "docs-package-manager-change"

function edition(page: Document) {
  const value = page.querySelector<HTMLElement>("[data-docs-edition]")?.dataset.docsEdition
  return value ? (JSON.parse(value) as Record<string, string>) : {}
}

function policy(): Manifest["preferences"] {
  const raw =
    document.querySelector<HTMLElement>("[data-docs-preferences]")?.dataset.docsPreferences
  return raw ? JSON.parse(raw) : undefined
}

export function pageContext(url = new URL(location.href)) {
  const current = scoped?.current(url)
  if (current) {
    const manager = url.searchParams.get("pm")
    return {
      ...(manager &&
        ["npm", "pnpm", "yarn", "bun"].includes(manager) && { packageManager: manager }),
      ...current.state.resolved,
    }
  }
  const choices = policy()
  const params = new URLSearchParams(url.searchParams)
  const unavailable: string[] = []
  for (const [name, choice] of Object.entries(choices ?? {})) {
    const key = name === "packageManager" ? "pm" : "ctx." + name
    const value = params.get(key)
    if (value !== null && !choice.values.includes(value)) {
      unavailable.push(name + "=" + value)
      params.delete(key)
    }
  }
  let notice = document.querySelector<HTMLElement>("[data-docs-unavailable-preference]")
  if (unavailable.length) {
    if (!notice) {
      notice = document.createElement("p")
      notice.dataset.docsUnavailablePreference = ""
      notice.setAttribute("role", "status")
      document.querySelector("main")?.prepend(notice)
    }
    notice.textContent = "Unavailable reading choice: " + unavailable.join(", ")
  } else notice?.remove()
  return sharedPageContext(edition(document), params.get("pm"), params, choices)
}

export function supportedChoice(name: string, value: string) {
  if (scoped?.current()?.state.definitions.some((axis) => axis.name === name))
    return scoped.choices(name).some((item) => item.value === value && item.available)
  const fixed = edition(document)[name]
  if (fixed) return value === fixed
  const choices = policy()?.[name]?.values
  return choices
    ? choices.includes(value)
    : name === "packageManager" && ["npm", "pnpm", "yarn", "bun"].includes(value)
}

export function selectChoice(name: string, value: string) {
  if (scoped?.current()?.state.definitions.some((axis) => axis.name === name))
    return scoped.choose(name, value)
  if (!supportedChoice(name, value) || pageContext()[name] === value) return
  const url = new URL(location.href)
  url.searchParams.set(name === "packageManager" ? "pm" : "ctx." + name, value)
  history.replaceState(history.state, "", url.href)
  window.dispatchEvent(new Event(managerChange))
}

export function watchPackageManager(listener: () => void, signal: AbortSignal) {
  window.addEventListener(managerChange, listener, { signal })
  window.addEventListener("popstate", listener, { signal })
}

export function withPageContext(href: string, context?: Record<string, string>) {
  if (scoped) return scoped.link(href, context)
  context ??= pageContext()
  if (!Object.keys(context).length) return href
  const url = new URL(href, location.href)
  const root = document.documentElement.dataset.docsRoot ?? "/"
  if (
    url.origin === location.origin &&
    url.pathname.startsWith(root) &&
    url.pathname.endsWith("/")
  ) {
    for (const [dimension, value] of Object.entries(context)) {
      const key = dimension === "packageManager" ? "pm" : "ctx." + dimension
      if (!url.searchParams.has(key)) url.searchParams.set(key, value)
    }
  }
  return url.href
}

export function canonicalContextUrl(url: URL, page: Document) {
  if (scoped) return url
  for (const dimension of Object.keys(edition(page)))
    url.searchParams.delete(dimension === "packageManager" ? "pm" : "ctx." + dimension)
  return url
}
