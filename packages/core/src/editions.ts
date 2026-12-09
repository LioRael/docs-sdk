import {
  defineDimensions,
  dimensionValueIds,
  conditionReferences,
  localeDimension,
} from "@docs-sdk-dev/reader"
import { DocsError } from "./model.js"
import type { Redirect } from "./outputs.js"
import { editionEntries, editionPrefix, editionRoute, type RouteStyle } from "./template.js"
import { createNavigation, type NavigableDocument, type NavigationNode } from "./navigation.js"

/**
 * How a project publishes its editions, as Lenso Docs' `editions` setting does. Every field is optional.
 *
 * - `defaultVersion` / `defaultLocale`: editions with these values also answer at a shorter URL without them, so
 *   `/cli/install/` opens the default edition of `cli/install`. The full URL stays canonical.
 * - `locales`: the languages the site offers; the language switcher lists each, even for a page that lacks one.
 * - `fallbackToDefaultLocale`: a missing translation links to the same version's original in `defaultLocale`
 *   instead of being listed as unavailable.
 * - `entry`: the page ID that serves as a version's home (default `index`); when a page is missing from another
 *   version, the version switcher links there instead.
 */
export interface EditionPolicy {
  profiles?: import("@docs-sdk-dev/reader").ContextPolicy["profiles"]
  compatibility?: import("@docs-sdk-dev/reader").ContextPolicy["compatibility"]
  axes?: import("@docs-sdk-dev/reader").DimensionDefinitions
  defaultVersion?: string
  defaultLocale?: string
  locales?: readonly string[]
  fallbackToDefaultLocale?: boolean
  entry?: string
}

const value = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/
const fields = new Set([
  "axes",
  "profiles",
  "compatibility",
  "defaultVersion",
  "defaultLocale",
  "locales",
  "fallbackToDefaultLocale",
  "entry",
])

/** Check the `editions` export; mistakes fail with `DOCS_PROJECT_INVALID` and the field. */
export function editionPolicy(input: unknown): EditionPolicy {
  if (input === undefined) return {}
  const fail = (message: string, field: string): never => {
    throw new DocsError("DOCS_PROJECT_INVALID", message, { field: `editions.${field}` })
  }
  if (typeof input !== "object" || input === null || Array.isArray(input))
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      'editions is an object, such as { defaultLocale: "en" }.',
      { field: "editions" },
    )
  const policy = input as Record<string, unknown>
  for (const key of Object.keys(policy))
    if (!fields.has(key))
      fail(
        `Unknown editions field ${key}; it takes defaultVersion, defaultLocale, locales, fallbackToDefaultLocale and entry.`,
        key,
      )
  for (const key of ["defaultVersion", "defaultLocale", "entry"] as const)
    if (
      policy[key] !== undefined &&
      (typeof policy[key] !== "string" || !value.test(policy[key] as string))
    )
      fail(`${key} must be a dimension value such as v2 or en.`, key)
  if (policy.axes !== undefined)
    defineDimensions(policy.axes as import("@docs-sdk-dev/reader").DimensionDefinitions)
  const record = (input: unknown): input is Record<string, unknown> =>
    input !== null && typeof input === "object" && !Array.isArray(input)
  const assignment = (input: unknown) =>
    record(input) &&
    Object.entries(input).every(
      ([key, selected]) => !!key && typeof selected === "string" && selected.length,
    )
  if (
    policy.profiles !== undefined &&
    (!record(policy.profiles) ||
      Object.entries(policy.profiles).some(([name, profile]) => !name || !assignment(profile)))
  )
    fail("profiles maps named alternatives to dimension values.", "profiles")
  if (
    policy.compatibility !== undefined &&
    (!Array.isArray(policy.compatibility) ||
      policy.compatibility.some(
        (rule) =>
          !record(rule) ||
          rule.when === undefined ||
          !record(rule.allow) ||
          Object.entries(rule.allow).some(
            ([key, choices]) =>
              !key ||
              !Array.isArray(choices) ||
              !choices.length ||
              choices.some((choice) => typeof choice !== "string" || !choice) ||
              new Set(choices).size !== choices.length,
          ),
      ))
  )
    fail(
      "compatibility rules need a when assignment and allowed values by dimension.",
      "compatibility",
    )
  for (const rule of (policy.compatibility ?? []) as NonNullable<EditionPolicy["compatibility"]>)
    conditionReferences(
      rule.when,
      (message) => fail(message, "compatibility"),
      () => {},
    )
  const axes = policy.axes as EditionPolicy["axes"]
  const localeAxis = axes?.[localeDimension({ axes })]
  const locale = localeAxis?.kind === "preference" ? undefined : localeAxis
  const declaredLocales = policy.locales
  if (
    declaredLocales !== undefined &&
    (!Array.isArray(declaredLocales) ||
      !declaredLocales.length ||
      declaredLocales.some((item) => typeof item !== "string" || !value.test(item)) ||
      new Set(declaredLocales).size !== declaredLocales.length)
  )
    fail('locales lists distinct language tags, such as ["en", "fr"].', "locales")
  if (
    policy.fallbackToDefaultLocale !== undefined &&
    typeof policy.fallbackToDefaultLocale !== "boolean"
  )
    fail("fallbackToDefaultLocale is true or false.", "fallbackToDefaultLocale")
  const defaultLocale = locale?.default ?? policy.defaultLocale
  const locales = (locale?.values && dimensionValueIds(locale.values)) ?? declaredLocales
  if (policy.fallbackToDefaultLocale && defaultLocale === undefined)
    fail(
      "fallbackToDefaultLocale needs defaultLocale, the language to fall back to.",
      "fallbackToDefaultLocale",
    )
  if (
    Array.isArray(locales) &&
    typeof defaultLocale === "string" &&
    !locales.includes(defaultLocale)
  )
    fail("defaultLocale must be one of locales.", "defaultLocale")
  return {
    ...policy,
    ...(typeof defaultLocale === "string" && { defaultLocale }),
    ...(Array.isArray(locales) && { locales }),
  } as EditionPolicy
}

/**
 * How a project spells edition URLs, the `urls` setting. Every field is optional and the default keeps the
 * pairs style.
 *
 * - `editions`: `"pairs"` (the default) names each dimension and its value after the scope,
 *   `/cli/version/v2/locale/fr/install/`; `"values"` puts only the values first, in the project's `dimensions`
 *   order, `/v2/fr/cli/install/` (or `/fr/v2/cli/install/` with `dimensions: ["locale", "version"]`).
 * - `omitDefaults`: canonical URLs leave out `editions.defaultVersion` and `editions.defaultLocale`, so the default
 *   edition is `/cli/install/`; the full URL redirects there. Without it, the full URL is canonical and the shorter
 *   ones redirect.
 * - `redirectPairs`: with the values style, the pairs-style URLs a site published before switching (and their default
 *   short forms) redirect to the new URLs.
 */
export interface UrlPolicy {
  editions?: "pairs" | "values"
  omitDefaults?: boolean
  redirectPairs?: boolean
}

const urlFields = new Set(["editions", "omitDefaults", "redirectPairs"])

/** Check the `urls` export against the edition policy; mistakes fail with `DOCS_PROJECT_INVALID` and the field. */
export function urlPolicy(
  input: unknown,
  editions: EditionPolicy = {},
  source?: string,
): UrlPolicy {
  if (input === undefined) return {}
  const fail = (message: string, field: string): never => {
    throw new DocsError("DOCS_PROJECT_INVALID", message, { source, field: `urls.${field}` })
  }
  if (typeof input !== "object" || input === null || Array.isArray(input))
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      'urls is an object, such as { editions: "values" }.',
      { source, field: "urls" },
    )
  const urls = input as Record<string, unknown>
  for (const key of Object.keys(urls))
    if (!urlFields.has(key))
      fail(`Unknown urls field ${key}; it takes editions, omitDefaults and redirectPairs.`, key)
  if (urls.editions !== undefined && urls.editions !== "pairs" && urls.editions !== "values")
    fail(
      'urls.editions is "pairs" (/cli/version/v2/install/) or "values" (/v2/cli/install/).',
      "editions",
    )
  for (const key of ["omitDefaults", "redirectPairs"] as const)
    if (urls[key] !== undefined && typeof urls[key] !== "boolean")
      fail(`urls.${key} is true or false.`, key)
  if (urls.omitDefaults && !editions.defaultVersion && !editions.defaultLocale)
    fail(
      "urls.omitDefaults needs editions.defaultVersion or editions.defaultLocale, the values to leave out.",
      "omitDefaults",
    )
  if (urls.redirectPairs && urls.editions !== "values")
    fail(
      'urls.redirectPairs redirects the pairs-style URLs after switching to editions: "values".',
      "redirectPairs",
    )
  return urls as UrlPolicy
}

const defaultValues = (policy: EditionPolicy) => {
  const defaults: Record<string, string> = {}
  if (policy.defaultVersion) defaults.version = policy.defaultVersion
  if (policy.defaultLocale) defaults[localeDimension(policy)] = policy.defaultLocale
  return defaults
}

/** The route style the compiler, redirects and checks share, from the `dimensions`, `urls` and `editions` settings. */
export function routeStyle(
  order: readonly string[] | undefined,
  urls: UrlPolicy = {},
  policy: EditionPolicy = {},
): RouteStyle {
  return {
    ...(order && { order }),
    ...(urls.editions === "values" && { editions: "values" as const }),
    ...(urls.omitDefaults && { omit: defaultValues(policy) }),
  }
}

const styleOf = (style: readonly string[] | RouteStyle | undefined): RouteStyle =>
  style === undefined
    ? {}
    : Array.isArray(style)
      ? { order: style as readonly string[] }
      : (style as RouteStyle)

type Edition = {
  route: string
  placementRoute?: string
  identity: { scope: string; id: string; dimensions: Record<string, string> }
}

/** Every URL of a document in a style without omissions: the full one and each with some default values left out. */
function variants(document: Edition, defaults: Record<string, string>, style: RouteStyle) {
  const { dimensions } = document.identity
  const droppable = Object.keys(defaults).filter((key) => dimensions[key] === defaults[key])
  const slug =
    document.route === "/" || document.placementRoute === "/"
      ? document.identity.id
      : document.route.split("/").at(-2)!
  const full = { order: style.order, editions: style.editions }
  const result: { route: string; dimensions: Record<string, string> }[] = []
  for (let mask = 0; mask < 1 << droppable.length; mask++) {
    const kept = Object.fromEntries(
      Object.entries(dimensions).filter(
        ([key]) => !droppable.some((name, bit) => mask & (1 << bit) && name === key),
      ),
    )
    result.push({
      route: editionRoute(
        { ...document.identity, dimensions: kept },
        slug,
        full,
        document.placementRoute,
      ),
      dimensions: kept,
    })
  }
  return result
}

/**
 * The other URLs default editions answer at: each edition whose version or locale is the default also answers
 * without that dimension in its URL, as a redirect (with `omit`, that short URL is the page's own and the full URL
 * redirects instead). With `pairs`, a values-style project also redirects every pairs-style URL. A URL a page already
 * owns stays the page's; so does one a declared redirect uses (pass their `from` routes as `taken`).
 */
export function defaultEditionRedirects(
  documents: readonly Edition[],
  policy: EditionPolicy,
  style?: readonly string[] | RouteStyle,
  taken: Iterable<string> = [],
  options: {
    /** Also redirect each page's pairs-style URLs (after switching to values). */ pairs?: boolean
  } = {},
): Redirect[] {
  const resolved = styleOf(style)
  const defaults = defaultValues(policy)
  const legacy = options.pairs && resolved.editions === "values"
  if (!Object.keys(defaults).length && !legacy) return []
  const routes = new Set([...documents.map((document) => document.route), ...taken])
  const redirects = new Map<string, string>()
  for (const document of documents) {
    // Every set of default dimensions can be left out: /cli/install/, /cli/version/v2/install/ and /cli/locale/en/install/.
    // With omitted defaults the short URL is the page's own, and the longer ones redirect to it.
    const urls = [
      ...variants(document, defaults, resolved),
      ...(legacy ? variants(document, defaults, { order: resolved.order }) : []),
    ]
    for (const { route: from } of urls)
      if (!routes.has(from) && !redirects.has(from)) redirects.set(from, document.route)
  }
  return [...redirects]
    .map(([from, to]) => ({ from, to }))
    .sort((left, right) => (left.from < right.from ? -1 : 1))
}

/**
 * A scope's own URL, such as `/components/` or `/reference/api/`, opens its first page in navigation order, the page
 * its header tab and breadcrumb link to, in the default edition where one exists. In the values style each edition
 * prefix does the same, `/fr/components/` in French, and the prefix itself (`/fr/`) opens the edition's first section.
 * A URL a page or another redirect already owns (pass the redirects' `from` routes as `taken`) stays theirs.
 */
export function scopeRootRedirects(
  documents: readonly NavigableDocument[],
  policy: EditionPolicy = {},
  taken: Iterable<string> = [],
  style?: readonly string[] | RouteStyle,
): Redirect[] {
  const resolved = styleOf(style)
  const defaults = defaultValues(policy)
  // Each edition prefix (none in the pairs style) answers for its scopes: /fr/components/ in French, /components/ by default.
  const prefixes = new Map<string, Record<string, string>>([["", defaults]])
  if (resolved.editions === "values")
    for (const document of documents)
      for (const { dimensions } of variants(document, defaults, resolved)) {
        const prefix = editionPrefix(dimensions, { order: resolved.order, editions: "values" })
        if (!prefixes.has(prefix)) prefixes.set(prefix, { ...defaults, ...dimensions })
      }
  const navigation = createNavigation(documents, { editions: policy })
  const routes = new Set([...documents.map((document) => document.route), ...taken])
  const redirects = new Map<string, string>()
  const first = (node: NavigationNode): string | undefined =>
    node.items[0]?.route ?? node.children.map(first).find(Boolean)
  for (const [prefix, dimensions] of prefixes) {
    // Navigation prefers the edition sharing the most dimensions with the current page; a reader arriving at a scope's
    // URL has none, so read navigation from a page in the edition that is not itself listed.
    const reader: NavigableDocument = {
      key: "",
      route: "",
      title: "",
      identity: { scope: "", id: "", dimensions },
    }
    const { sections } = navigation.for(reader)
    const add = (from: string, to: string | undefined) => {
      if (to && !routes.has(from) && !redirects.has(from)) redirects.set(from, to)
    }
    const visit = (node: NavigationNode) => {
      if (node.scope) add(`${prefix}/${node.scope}/`, first(node))
      node.children.forEach(visit)
    }
    sections.forEach(visit)
    // An edition's own URL, such as /fr/, opens its first section.
    if (prefix) add(`${prefix}/`, sections.map(first).find(Boolean))
  }
  return [...redirects]
    .map(([from, to]) => ({ from, to }))
    .sort((left, right) => (left.from < right.from ? -1 : 1))
}

/**
 * In the values style an edition URL starts with dimension values, so they must not read as anything else: a value
 * may not be a top-level scope, a reserved site directory (pass them as `reserved`), or a value of another dimension.
 * Fails with `DOCS_PROJECT_INVALID` at the first page that uses a conflicting value.
 */
export function checkEditionRoutes(
  documents: readonly (Edition & { key?: string; provenance?: readonly { source: string }[] })[],
  style?: readonly string[] | RouteStyle,
  reserved: readonly string[] = [],
) {
  const resolved = styleOf(style)
  if (resolved.editions !== "values") return
  const scopes = new Map<string, string>()
  for (const document of documents) {
    const name = document.placementRoute?.split("/")[1] ?? document.identity.scope.split("/")[0]!
    if (!scopes.has(name.toLowerCase())) scopes.set(name.toLowerCase(), name)
  }
  const owners = new Map<string, string>()
  for (const document of documents)
    for (const [key, value] of editionEntries(document.identity.dimensions, resolved.order)) {
      const name = value.toLowerCase()
      const location = {
        source: document.provenance?.[0]?.source,
        document: document.key,
        field: "urls.editions",
      }
      const fail = (message: string): never => {
        throw new DocsError("DOCS_PROJECT_INVALID", message, location)
      }
      if (scopes.has(name))
        fail(
          `The ${key} ${value} would start URLs such as /${value}/..., as the ${scopes.get(name)} section does. ` +
            'Rename the section or the value, or keep urls.editions "pairs".',
        )
      if (reserved.includes(name))
        fail(
          `The ${key} ${value} would start URLs such as /${value}/..., a directory the build writes. Rename the value.`,
        )
      const owner = owners.get(name)
      if (owner !== undefined && owner !== key)
        fail(
          `${value} is both a ${owner} and a ${key}, so /${value}/... could be either. Rename one value.`,
        )
      owners.set(name, key)
    }
}
