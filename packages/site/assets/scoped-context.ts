import { createDimensionRuntime } from "@docs-sdk-dev/reader"
import { contextParameter } from "@docs-sdk-dev/web/context-bridge"

type Input = Parameters<typeof createDimensionRuntime>[0] & {
  redirects?: { from: string; to: string }[]
}
type Values = Record<string, string>
export async function loadScopedContext() {
  const root = document.documentElement.dataset.docsRoot ?? "/"
  const response = await fetch(root + "dimensions.json")
  if (!response.ok) throw new Error("Cannot read published dimensions.")
  const manifest: Input = await response.json()
  const pages = new Map(
    manifest.documents.map((page) => [
      new URL(page.route.replace(/^\//, ""), location.origin + root).pathname,
      page.identity,
    ]),
  )
  if (manifest.documents[0]) pages.set(root, manifest.documents[0].identity)
  for (const redirect of manifest.redirects ?? []) {
    const target = pages.get(root + redirect.to.slice(1))
    if (redirect.to.startsWith("/") && target) pages.set(root + redirect.from.slice(1), target)
  }
  const storage = (type: "localStorage" | "sessionStorage") => ({
    read(id: string) {
      try {
        return window[type].getItem("docs:" + root + ":" + id) ?? undefined
      } catch {
        return undefined
      }
    },
    write(id: string, value: string | undefined) {
      try {
        const key = "docs:" + root + ":" + id
        if (value === undefined) window[type].removeItem(key)
        else window[type].setItem(key, value)
      } catch {
        /* Storage may be disabled. */
      }
    },
  })
  const runtime = createDimensionRuntime(manifest, {
    storage: { local: storage("localStorage"), session: storage("sessionStorage") },
  })
  function current(url = new URL(location.href)) {
    const identity = pages.get(url.pathname)
    if (!identity) return
    const requested: Values = {}
    for (const [key, value] of url.searchParams) {
      if (key === "pm") requested.packageManager = value
      else if (key.startsWith("ctx.")) requested[key.slice(4)] = value
    }
    const options = { requested, edition: identity.dimensions }
    return { identity, options, state: runtime.inspect(identity, options) }
  }
  function choose(name: string, value: string) {
    const page = current()
    if (!page) return
    const choice = runtime
      .choices(page.identity, name, page.options)
      .find((item) => item.value === value)
    if (
      !choice ||
      (!choice.available && !choice.reasons.some((reason) => reason.reason === "fallback"))
    )
      return
    runtime.select(page.identity, name, value, page.options)
    const axis = page.state.definitions.find((axis) => axis.name === name)!
    const url = new URL(location.href)
    url.searchParams.set(contextParameter(name), value)
    if (axis.kind === "edition" && choice.route) {
      url.pathname = root + choice.route.replace(/^\//, "")
      if (pages.get(url.pathname)?.dimensions[name] === value)
        url.searchParams.delete(contextParameter(name))
    }
    if (url.pathname !== location.pathname) location.assign(url.href)
    else {
      history.replaceState(history.state, "", url.href)
      window.dispatchEvent(new Event("docs-package-manager-change"))
    }
  }
  function link(href: string, overrides?: Values) {
    const url = new URL(href, location.href)
    const next = pages.get(url.pathname)
    const here = current()
    if (!here || !next || url.origin !== location.origin) return href
    const target = runtime.inspect(next)
    const names = new Set(target.definitions.map((axis) => axis.id))
    const requested: Values = {}
    const previous = new URL(location.href)
    for (const [key, value] of previous.searchParams) {
      if (!key.startsWith("want.")) continue
      const axis = target.definitions.find((axis) => axis.id === key.slice(5))
      if (axis) requested[axis.name] = value
      else url.searchParams.set(key, value)
    }
    for (const axis of here.state.definitions) {
      const override = overrides?.[axis.name]
      const value =
        (override !== here.state.resolved[axis.name] ? override : undefined) ??
        here.options.requested[axis.name] ??
        here.identity.dimensions[axis.name] ??
        here.state.requested[axis.name]
      if (value && names.has(axis.id)) requested[axis.name] = value
      else if (value) url.searchParams.set("want." + axis.id, value)
    }
    const manager = overrides?.packageManager ?? here.options.requested.packageManager
    if (
      manager &&
      !target.definitions.some((axis) => axis.name === "packageManager") &&
      ["npm", "pnpm", "yarn", "bun"].includes(manager)
    )
      url.searchParams.set("pm", manager)
    for (const axis of target.definitions) {
      const value = url.searchParams.get(contextParameter(axis.name))
      if (value) requested[axis.name] = value
      else if (
        overrides?.[axis.name] &&
        !here.state.definitions.some((item) => item.name === axis.name)
      )
        requested[axis.name] = overrides[axis.name]!
    }
    const result = runtime.inspect(next, {
      requested: { ...next.dimensions, ...target.requested, ...requested },
    })
    if (result.document) url.pathname = root + result.document.route.replace(/^\//, "")
    for (const [name, value] of Object.entries(requested)) {
      const editionValue = result.document?.identity.dimensions[name]
      const routeValue =
        editionValue ?? (name === "locale" ? manifest.dimensionPolicy?.defaultLocale : undefined)
      if (routeValue !== value) url.searchParams.set(contextParameter(name), value)
    }
    return url.href
  }
  function searchFilter(requested: Values) {
    const here = current()
    const local = new Map(
      here?.state.definitions
        .filter((axis) => axis.owner.kind !== "project")
        .map((axis) => [axis.name, axis.id]),
    )
    const matches = new Map<string, boolean>()
    return (route: string) => {
      const path = new URL(route, location.href).pathname
      if (matches.has(path)) return matches.get(path)!
      const target = pages.get(path)
      if (!target) return false
      const definitions = runtime.registry.definitions(target)
      const context = Object.fromEntries(
        Object.entries(requested).filter(
          ([name]) => !local.has(name) || definitions.some((axis) => axis.id === local.get(name)),
        ),
      )
      const selected = runtime.inspect(target, { requested: context }).document
      const same = selected?.identity === target
      matches.set(path, same)
      return same
    }
  }
  return {
    current,
    choose,
    link,
    searchFilter,
    choices(name: string) {
      const page = current()
      return page ? runtime.choices(page.identity, name, page.options) : []
    },
  }
}
