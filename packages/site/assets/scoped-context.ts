import { canonicalJson, projectReadingChoices, selectContextProjection } from "@docs-sdk-dev/reader"
import { createDimensionRuntime, type Identity } from "@docs-sdk-dev/reader"
import { contextParameter } from "@docs-sdk-dev/web/context-url"
import { sitePersistence } from "./browser-persistence.ts"

type Input = Omit<Parameters<typeof createDimensionRuntime>[0], "documents"> & {
  redirects?: { from: string; to: string }[]
  documents: readonly (Parameters<typeof createDimensionRuntime>[0]["documents"][number] & {
    contextDefaults?: Values
    contextVariants?: readonly { context: Values }[]
  })[]
  contextPageDefaults?: Record<string, Values>
  contextPages?: Record<string, { context: Values; file: string }[]>
}
type Values = Record<string, string>
export async function loadScopedContext(root: string, response: Response) {
  if (!response.ok) throw new Error("Cannot read published dimensions.")
  const manifest = (await response.json()) as Input
  const pages = new Map(
    manifest.documents.map((page) => [
      new URL(page.route.replace(/^\//, ""), location.origin + root).pathname,
      page.identity,
    ]),
  )
  if (manifest.documents[0]) pages.set(root, manifest.documents[0].identity)
  const contextualPages = new Map(
    Object.entries(manifest.contextPages ?? {}).map(
      ([route, files]) => [root + route.replace(/^\//, ""), files] as const,
    ),
  )
  if (!contextualPages.has(root) && manifest.documents[0])
    contextualPages.set(
      root,
      contextualPages.get(root + manifest.documents[0].route.slice(1)) ?? [],
    )
  for (const redirect of manifest.redirects ?? []) {
    const target = pages.get(root + redirect.to.slice(1))
    if (redirect.to.startsWith("/") && target) pages.set(root + redirect.from.slice(1), target)
  }
  const persistence = await sitePersistence()
  const runtime = createDimensionRuntime(manifest, { persistence })
  const localeKey = runtime.registry.localeKey
  runtime.subscribe(() => window.dispatchEvent(new Event("docs-package-manager-change")))
  let locks: Values | undefined
  let transitionChoice: ((url: URL, commit: () => void, animate: boolean) => boolean) | undefined
  function current(url = new URL(location.href)) {
    const identity = pages.get(url.pathname)
    if (!identity) return
    const requested: Values = {}
    for (const [key, value] of url.searchParams) {
      if (key === "pm") requested.packageManager = value
      else if (key.startsWith("ctx.")) requested[key.slice(4)] = value
    }
    const axes = runtime.registry.definitions(identity)
    for (const axis of axes) if (axis.url === false) delete requested[axis.name]
    const options = { requested, edition: identity.dimensions, locked: locks }
    return { identity, options, state: runtime.inspect(identity, options) }
  }
  function contextPage(url: URL) {
    if (url.origin !== location.origin) return
    const available = contextualPages.get(url.pathname)
    if (!available?.length) return
    const currentContext = current(url)?.state
    const values = { ...currentContext?.effective, ...currentContext?.resolved }
    const route = "/" + url.pathname.slice(root.length)
    const baseline =
      manifest.contextPageDefaults?.[route] ??
      (url.pathname === root
        ? manifest.contextPageDefaults?.[manifest.documents[0]?.route ?? ""]
        : undefined)
    return selectContextProjection(available, values, baseline)?.file
  }
  function validateChoice(
    name: string,
    value: string | undefined,
    requested?: Values,
    identity: Identity | undefined = current()?.identity,
  ) {
    const page = current()
    if (!page || !identity) return
    return runtime.validateSelection(identity, name, value, {
      ...page.options,
      edition: identity.dimensions,
      requested: { ...page.options.requested, ...requested },
    })
  }

  function applyChoice(name: string, value: string | undefined) {
    const page = current()
    const axis = page?.state.definitions.find((axis) => axis.name === name)
    if (!page || !axis || (axis.url === false && axis.kind !== "edition")) return
    const choice =
      value === undefined
        ? undefined
        : runtime.choices(page.identity, name, page.options).find((item) => item.value === value)
    const url = new URL(location.href)
    const param = contextParameter(name)
    if (value === undefined) url.searchParams.delete(param)
    else if (axis.url !== false) url.searchParams.set(param, value)
    if (axis.kind === "edition" && choice?.route) {
      url.pathname = root + choice.route.replace(/^\//, "")
      if (pages.get(url.pathname)?.dimensions[name] === value) url.searchParams.delete(param)
    }
    if (url.pathname !== location.pathname) location.assign(url.href)
    else if (url.href !== location.href) {
      history.replaceState(history.state, "", url.href)
      window.dispatchEvent(new Event("docs-package-manager-change"))
    }
  }
  function choose(name: string, value: string, animate = false) {
    const page = current()
    if (!page || Object.hasOwn(locks ?? {}, name)) return
    const choice = runtime
      .choices(page.identity, name, page.options)
      .find((item) => item.value === value)
    if (
      !choice ||
      (!choice.available && !choice.reasons.some(({ reason }) => reason === "fallback"))
    )
      return
    try {
      validateChoice(name, value)
    } catch {
      return
    }
    const remember = () => runtime.select(page.identity, name, value, page.options)
    const url = new URL(location.href)
    url.searchParams.set(contextParameter(name), value)
    if (
      transitionChoice?.(
        url,
        () => {
          remember()
          window.dispatchEvent(new Event("docs-package-manager-change"))
        },
        animate,
      )
    )
      return
    remember()
    applyChoice(name, value)
  }
  function remember(name: string, value: string, href: string) {
    const here = current()
    const axis = here?.state.definitions.find((axis) => axis.name === name)
    if (!here || !axis?.values.includes(value) || Object.hasOwn(locks ?? {}, name)) return
    const url = new URL(href, location.href)
    if (url.origin !== location.origin) return
    const destination = pages.get(url.pathname)
    const sameAxis =
      destination && runtime.registry.definitions(destination).some(({ id }) => id === axis.id)
    const target = sameAxis ? destination : here.identity
    const locale = target.dimensions[localeKey] ?? manifest.dimensionPolicy?.defaultLocale
    runtime.select(target, name, value, {
      edition: target.dimensions,
      ...(locale && { requested: { [localeKey]: locale } }),
    })
  }

  function localize(href: string, locale: string) {
    const url = new URL(href, location.href)
    if (url.origin !== location.origin) return href
    const entry = pages.get(url.pathname)
    if (!entry) return href
    const result = runtime.inspect(entry, {
      requested: { ...entry.dimensions, [localeKey]: locale },
    })
    const selected = result.document
    if (!selected || selected.identity.dimensions[localeKey] !== locale) return href
    if (entry !== selected.identity) url.pathname = root + selected.route.replace(/^\//, "")
    return url.pathname + url.search + url.hash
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
      if (axis?.url === false && axis.kind !== "edition") continue
      if (axis) requested[axis.name] = value
      else url.searchParams.set(key, value)
    }
    for (const axis of here.state.definitions) {
      if (axis.kind === "preference" && axis.url === false) continue
      const override = overrides?.[axis.name]
      const siteLocale = axis.name === localeKey && axis.owner.kind === "project"
      const defaultLocale = siteLocale ? manifest.dimensionPolicy?.defaultLocale : undefined
      const value =
        (override !== here.state.resolved[axis.name] ? override : undefined) ??
        here.options.requested[axis.name] ??
        (siteLocale && next.dimensions[localeKey] !== defaultLocale
          ? next.dimensions[localeKey]
          : undefined) ??
        here.identity.dimensions[axis.name] ??
        defaultLocale ??
        (axis.contextKey &&
        !axis.persistence &&
        Object.hasOwn(projectReadingChoices(manifest.dimensionDeclarations) ?? {}, axis.name)
          ? here.state.resolved[axis.name]
          : undefined)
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
      if (axis.kind === "preference" && axis.url === false) continue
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
    // Keep the existing `pm` parameter ahead of generated Context query parameters.
    if (
      requested.packageManager &&
      result.document?.identity.dimensions.packageManager !== requested.packageManager
    )
      url.searchParams.set("pm", requested.packageManager)
    for (const [name, value] of Object.entries(requested)) {
      if (name === "packageManager") continue
      if (!Object.hasOwn(result.available, name)) {
        url.searchParams.delete(contextParameter(name))
        continue
      }
      const editionValue = result.document?.identity.dimensions[name]
      const routeValue =
        editionValue ?? (name === localeKey ? manifest.dimensionPolicy?.defaultLocale : undefined)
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
    const matches = new Map<string, string | null>()
    const projections = new Map(manifest.documents.map((page) => [page.route, page]))
    return (route: string, selector?: Values) => {
      const path = new URL(route, location.href).pathname
      if (!matches.has(path)) {
        const target = pages.get(path)
        if (!target) return false
        const definitions = runtime.registry.definitions(target)
        const context = Object.fromEntries(
          Object.entries(requested).filter(
            ([name]) => !local.has(name) || definitions.some((axis) => axis.id === local.get(name)),
          ),
        )
        const selected = runtime.inspect(target, { requested: context })
        const page = selected.document && projections.get(selected.document.route)
        const projection =
          page &&
          (selectContextProjection(
            page.contextVariants ?? [],
            selected.effective,
            page.contextDefaults,
          )?.context ??
            page.contextDefaults)
        matches.set(
          path,
          selected.document?.identity === target
            ? canonicalJson({ ...projection, ...page?.availability })
            : null,
        )
      }
      return matches.get(path) === canonicalJson(selector ?? {})
    }
  }
  return {
    localeKey,
    contextPage,
    current,
    choose,
    remember,
    localize,
    applyChoice,
    validateChoice,
    setChoiceTransition(handler: NonNullable<typeof transitionChoice>) {
      transitionChoice = handler
    },
    lock(locked: Values, signal: AbortSignal) {
      locks = locked
      signal.addEventListener(
        "abort",
        () => {
          if (locked === locks) locks = undefined
        },
        { once: true },
      )
    },
    link,
    searchFilter,
    choices(name: string) {
      const page = current()
      if (!page) return []
      const axis = page.state.definitions.find((axis) => axis.name === name)
      return runtime.choices(page.identity, name, page.options).map((choice) => ({
        ...choice,
        label: axis?.presentation?.valueLabels?.[choice.value] ?? choice.value,
      }))
    },
  }
}
