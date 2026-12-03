import type { ContextController, PublishedContext } from "@docs-sdk-dev/core/context"
import { contextParameter } from "@docs-sdk-dev/web/context-bridge"
import { sharedPageContext, type Manifest } from "@docs-sdk-dev/core/document-reader"

export let scoped:
  Awaited<ReturnType<typeof import("./scoped-context.ts").loadScopedContext>> | undefined
export async function loadDimensions() {
  if (document.querySelector("[data-docs-dimensions]"))
    scoped = await (await import("./scoped-context.ts")).loadScopedContext()
}

export const managerChange = "docs-package-manager-change"

let pageBridge: { root: ContextController; contract: PublishedContext } | undefined

export function setPageBridge(
  root: ContextController,
  contract: PublishedContext,
  signal: AbortSignal,
) {
  const current = { root, contract }
  pageBridge = current
  signal.addEventListener(
    "abort",
    () => {
      if (pageBridge === current) pageBridge = undefined
    },
    { once: true },
  )
}

export function mayReadPageContext(grant: string, key: string) {
  const grants = pageBridge?.contract.grants
  return !!grants && Object.hasOwn(grants, grant) && (grants[grant]?.read.includes(key) ?? false)
}

function contextSelections() {
  const installed = pageBridge
  return Object.fromEntries<string>(
    installed?.contract.keys.flatMap(({ id }) => {
      const value = installed.root.get(id)
      return typeof value === "string" ? [[id, value]] : []
    }) ?? [],
  )
}

function edition(page: Document) {
  const value = page.querySelector<HTMLElement>("[data-docs-edition]")?.dataset.docsEdition
  return value ? (JSON.parse(value) as Record<string, string>) : {}
}

function policy(): Manifest["preferences"] {
  const raw =
    document.querySelector<HTMLElement>("[data-docs-preferences]")?.dataset.docsPreferences
  return raw ? JSON.parse(raw) : undefined
}

export function pageContext(url = new URL(location.href)): Record<string, string> {
  const current = scoped?.current(url)
  if (current) {
    const manager = url.searchParams.get("pm")
    return {
      ...(manager &&
        ["npm", "pnpm", "yarn", "bun"].includes(manager) && { packageManager: manager }),
      ...contextSelections(),
      ...current.state.resolved,
    }
  }
  const choices = policy()
  const params = new URLSearchParams(url.searchParams)
  const unavailable: string[] = []
  for (const [name, choice] of Object.entries(choices ?? {})) {
    const key = contextParameter(name)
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
  return {
    ...sharedPageContext(edition(document), params.get("pm"), params, choices),
    ...contextSelections(),
  }
}

export function supportedChoice(name: string, value: string) {
  if (scoped?.current()?.state.definitions.some((axis) => axis.name === name))
    return scoped.choices(name).some((item) => item.value === value && item.available)
  if (pageBridge?.contract.keys.some(({ id }) => name === id))
    return (
      pageBridge.root.canSet?.(name) !== false &&
      (pageBridge.root.options(name)?.includes(value) ?? false)
    )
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
  if (!supportedChoice(name, value)) return
  if (pageBridge?.contract.keys.some(({ id }) => name === id))
    return pageBridge.root.set(name, value)
  if (pageContext()[name] === value) return
  const url = new URL(location.href)
  url.searchParams.set(contextParameter(name), value)
  history.replaceState(history.state, "", url.href)
  window.dispatchEvent(new Event(managerChange))
}

export function watchPackageManager(listener: () => void, signal: AbortSignal) {
  window.addEventListener(managerChange, listener, { signal })
  window.addEventListener("popstate", listener, { signal })
}

export function withPageContext(href: string, context?: Record<string, string>) {
  if (scoped) return scoped.link(href, context)
  context ??= Object.fromEntries(
    Object.entries(pageContext()).filter(
      ([name]) =>
        new URL(location.href).searchParams.has(contextParameter(name)) ||
        Object.hasOwn(edition(document), name),
    ),
  )
  if (!Object.keys(context).length) return href
  const url = new URL(href, location.href)
  const root = document.documentElement.dataset.docsRoot ?? "/"
  if (
    url.origin === location.origin &&
    url.pathname.startsWith(root) &&
    url.pathname.endsWith("/")
  ) {
    for (const [dimension, value] of Object.entries(context)) {
      const key = contextParameter(dimension)
      if (!url.searchParams.has(key)) url.searchParams.set(key, value)
    }
  }
  return url.href
}

export function canonicalContextUrl(url: URL, page: Document) {
  if (scoped) return url
  for (const dimension of Object.keys(edition(page)))
    url.searchParams.delete(contextParameter(dimension))
  return url
}
