import { DocsError } from "./model.js"
import type { Redirect } from "./outputs.js"
import { editionRoute } from "./template.js"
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
  defaultVersion?: string
  defaultLocale?: string
  locales?: readonly string[]
  fallbackToDefaultLocale?: boolean
  entry?: string
}

const value = /^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/
const fields = new Set(["defaultVersion", "defaultLocale", "locales", "fallbackToDefaultLocale", "entry"])

/** Check the `editions` export; mistakes fail with `DOCS_PROJECT_INVALID` and the field. */
export function editionPolicy(input: unknown): EditionPolicy {
  if (input === undefined) return {}
  const fail = (message: string, field: string): never => {
    throw new DocsError("DOCS_PROJECT_INVALID", message, { field: `editions.${field}` })
  }
  if (typeof input !== "object" || input === null || Array.isArray(input))
    throw new DocsError("DOCS_PROJECT_INVALID", "editions is an object, such as { defaultLocale: \"en\" }.", { field: "editions" })
  const policy = input as Record<string, unknown>
  for (const key of Object.keys(policy)) if (!fields.has(key))
    fail(`Unknown editions field ${key}; it takes defaultVersion, defaultLocale, locales, fallbackToDefaultLocale and entry.`, key)
  for (const key of ["defaultVersion", "defaultLocale", "entry"] as const)
    if (policy[key] !== undefined && (typeof policy[key] !== "string" || !value.test(policy[key] as string))) fail(`${key} must be a dimension value such as v2 or en.`, key)
  const locales = policy.locales
  if (locales !== undefined && (!Array.isArray(locales) || !locales.length || locales.some(item => typeof item !== "string" || !value.test(item))
    || new Set(locales).size !== locales.length)) fail("locales lists distinct language tags, such as [\"en\", \"fr\"].", "locales")
  if (policy.fallbackToDefaultLocale !== undefined && typeof policy.fallbackToDefaultLocale !== "boolean") fail("fallbackToDefaultLocale is true or false.", "fallbackToDefaultLocale")
  if (policy.fallbackToDefaultLocale && policy.defaultLocale === undefined) fail("fallbackToDefaultLocale needs defaultLocale, the language to fall back to.", "fallbackToDefaultLocale")
  if (Array.isArray(locales) && typeof policy.defaultLocale === "string" && !locales.includes(policy.defaultLocale))
    fail("defaultLocale must be one of locales.", "defaultLocale")
  return policy as EditionPolicy
}

/**
 * The shorter URLs default editions answer at: each edition whose version or locale is the default also answers
 * without that dimension in its URL, as a redirect. A URL a page already owns stays the page's; so does one a
 * declared redirect uses (pass their `from` routes as `taken`).
 */
export function defaultEditionRedirects(documents: readonly { route: string; identity: { scope: string; id: string; dimensions: Record<string, string> } }[],
  policy: EditionPolicy, order?: readonly string[], taken: Iterable<string> = []): Redirect[] {
  const defaults: Record<string, string> = {}
  if (policy.defaultVersion) defaults.version = policy.defaultVersion
  if (policy.defaultLocale) defaults.locale = policy.defaultLocale
  if (!Object.keys(defaults).length) return []
  const routes = new Set([...documents.map(document => document.route), ...taken])
  const redirects = new Map<string, string>()
  for (const document of documents) {
    const { dimensions } = document.identity
    const droppable = Object.keys(defaults).filter(key => dimensions[key] === defaults[key])
    // Every non-empty set of default dimensions can be left out: /cli/install/, /cli/version/v2/install/ and /cli/locale/en/install/.
    for (let mask = 1; mask < 1 << droppable.length; mask++) {
      const kept = Object.fromEntries(Object.entries(dimensions).filter(([key]) => !droppable.some((name, bit) => mask & (1 << bit) && name === key)))
      const from = editionRoute({ ...document.identity, dimensions: kept }, document.route.split("/").at(-2)!, order)
      if (!routes.has(from) && !redirects.has(from)) redirects.set(from, document.route)
    }
  }
  return [...redirects].map(([from, to]) => ({ from, to })).sort((left, right) => left.from < right.from ? -1 : 1)
}

/**
 * A scope's own URL, such as `/components/` or `/reference/api/`, opens its first page in navigation order, the page
 * its header tab and breadcrumb link to, in the default edition where one exists. A URL a page or another redirect
 * already owns (pass the redirects' `from` routes as `taken`) stays theirs.
 */
export function scopeRootRedirects(documents: readonly NavigableDocument[], policy: EditionPolicy = {}, taken: Iterable<string> = []): Redirect[] {
  const dimensions: Record<string, string> = {}
  if (policy.defaultVersion) dimensions.version = policy.defaultVersion
  if (policy.defaultLocale) dimensions.locale = policy.defaultLocale
  // Navigation prefers the edition sharing the most dimensions with the current page; a reader arriving at a scope's
  // URL has none, so read navigation from a page in the default edition that is not itself listed.
  const reader: NavigableDocument = { key: "", route: "", title: "", identity: { scope: "", id: "", dimensions } }
  const { sections } = createNavigation(documents, { editions: policy }).for(reader)
  const routes = new Set([...documents.map(document => document.route), ...taken])
  const redirects: Redirect[] = []
  const first = (node: NavigationNode): string | undefined => node.items[0]?.route ?? node.children.map(first).find(Boolean)
  const visit = (node: NavigationNode) => {
    const from = `/${node.scope}/`
    const to = first(node)
    if (node.scope && to && !routes.has(from)) redirects.push({ from, to })
    node.children.forEach(visit)
  }
  sections.forEach(visit)
  return redirects.sort((left, right) => left.from < right.from ? -1 : 1)
}
