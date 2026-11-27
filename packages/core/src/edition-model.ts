import type { EditionPolicy } from "./editions.js"
import type { NavigableDocument } from "./navigation.js"

/**
 * The Editions primitive: versions, languages and any other dimension of one document, as state and actions that
 * work without a browser. Navigation, the site's switchers, agents and embedded apps all use it, so a reader, a
 * script and an agent resolve the same edition for the same request.
 *
 * - State (`state`): the page's dimensions, one switcher per dimension with each value's choice, and every edition.
 * - Actions: `switch` changes one dimension and keeps the others; `resolve` finds the edition for a reader's context.
 * - Policy: the project's `editions` export decides offered locales, fallback to the default locale, and version
 *   entry pages, as Lenso Docs' editions do.
 *
 * Framework parts render this state; `@docs-sdk-dev/solid/editions` is the Solid one.
 */

/** One value of a dimension: the edition that changes only this dimension, or no route when that edition does not exist. */
export interface EditionChoice {
  value: string
  route?: string
  current: boolean
  /**
   * How the route was found when no edition changes only this dimension: `fallback` is the original in the default
   * locale (named by `fallback`), `entry` is the other version's entry page.
   */
  via?: "fallback" | "entry"
  fallback?: string
}
/** The choices for one dimension of the current document. */
export interface EditionSwitcher { dimension: string; choices: EditionChoice[] }
export interface EditionsState<Document extends NavigableDocument = NavigableDocument> {
  /** The page's own dimension values. */
  current: Record<string, string>
  /** One switcher per dimension the document varies in, in the project's dimension order; empty for a page with one edition. */
  dimensions: EditionSwitcher[]
  /** Every edition of the document, in document order. */
  editions: { document: Document; dimensions: Record<string, string>; current: boolean }[]
}
/**
 * The edition a reader gets for a context: `exact` when one matches, `fallback` for the original of a missing
 * translation, `entry` for the home page of a version the document is missing from, or `unavailable` with the
 * editions that exist.
 */
export type EditionResolution<Document extends NavigableDocument = NavigableDocument> =
  | { status: "exact" | "fallback" | "entry"; document: Document }
  | { status: "unavailable"; available: Document[] }

export interface EditionsOptions {
  /** Dimension order; defaults to version, then locale, others alphabetically. */
  dimensions?: readonly string[]
  /** The project's edition policy. */
  editions?: EditionPolicy
}

const order = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0
/** Values sort as people read them: v2 before v10. */
const natural = (left: string, right: string) => left.localeCompare(right, "en", { numeric: true })
const editionKey = (scope: string, id: string, dimensions: Record<string, string>) =>
  `${scope}/${id}@${Object.entries(dimensions).sort(([left], [right]) => order(left, right)).map(([key, value]) => `${key}=${value}`).join(",")}`
/** Two editions agree on every dimension but `except`. */
const same = (left: Record<string, string>, right: Record<string, string>, except?: string) =>
  [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key => key === except || left[key] === right[key])

export function createEditions<Document extends NavigableDocument>(documents: readonly Document[], options: EditionsOptions = {}) {
  const policy = options.editions ?? {}
  const dimensionOrder = options.dimensions ?? ["version", "locale"]
  const rank = (key: string) => { const index = dimensionOrder.indexOf(key); return index === -1 ? dimensionOrder.length : index }
  const byEdition = new Map(documents.map(document => [editionKey(document.identity.scope, document.identity.id, document.identity.dimensions), document]))
  const byDocument = new Map<string, Document[]>()
  const versionsOf = new Map<string, Set<string>>()
  for (const document of documents) {
    const key = `${document.identity.scope}/${document.identity.id}`
    const editions = byDocument.get(key)
    if (editions) editions.push(document)
    else byDocument.set(key, [document])
    if (document.identity.dimensions.version !== undefined) {
      const versions = versionsOf.get(document.identity.scope) ?? new Set<string>()
      versions.add(document.identity.dimensions.version)
      versionsOf.set(document.identity.scope, versions)
    }
  }
  const find = (scope: string, id: string, dimensions: Record<string, string>) => byEdition.get(editionKey(scope, id, dimensions))
  const editionsOf = (page: { identity: { scope: string; id: string } }) => byDocument.get(`${page.identity.scope}/${page.identity.id}`) ?? []

  /** The choice for one value of one dimension, from a page's point of view. */
  function choice(page: NavigableDocument, dimension: string, value: string): EditionChoice {
    const mine = page.identity.dimensions
    const editions = editionsOf(page)
    const result = { value, current: mine[dimension] === value }
    const target = editions.find(document => document.identity.dimensions[dimension] === value && same(document.identity.dimensions, mine, dimension))
    if (target) return { ...result, route: target.route }
    // A missing translation: the original in the default locale with the requested value, when the project falls
    // back to it, so switching to German, or to v1 of a page v1 has only in English, opens that original as resolve does.
    const wanted = { ...mine, [dimension]: value }
    if (policy.fallbackToDefaultLocale && policy.defaultLocale && wanted.locale !== undefined && wanted.locale !== policy.defaultLocale) {
      const original = editions.find(document => same(document.identity.dimensions, { ...wanted, locale: policy.defaultLocale! }))
      if (original) return { ...result, route: original.route, via: "fallback", fallback: policy.defaultLocale }
    }
    // A page missing from another version: that version's entry page, in the reader's other dimensions.
    if (dimension === "version") {
      const home = find(page.identity.scope, policy.entry ?? "index", { ...mine, version: value })
      if (home && home.identity.id !== page.identity.id) return { ...result, route: home.route, via: "entry" }
    }
    return result
  }

  return {
    /** Every edition of the page's document, in document order. */
    of: (page: { identity: { scope: string; id: string } }) => editionsOf(page),

    /** What switchers and edition lists show for a page. */
    state(page: Document): EditionsState<Document> {
      const editions = editionsOf(page).length ? editionsOf(page) : [page]
      const mine = page.identity.dimensions
      const scopeVersions = [...versionsOf.get(page.identity.scope) ?? []]
      // Offered locales, or other versions of the section, make a switcher even for a page with one edition.
      const versioned = mine.version !== undefined && scopeVersions.length > 1
      const offered = !!policy.locales && mine.locale !== undefined
      const names = editions.length < 2 && !offered && !versioned ? []
        : [...new Set([...editions.flatMap(document => Object.keys(document.identity.dimensions)), ...versioned ? ["version"] : []])]
          .sort((left, right) => rank(left) - rank(right) || order(left, right))
      const dimensions = names.flatMap(dimension => {
        // Versions are those the section publishes; languages are the page's own, plus the ones the project offers.
        const values = [...new Set([...editions.flatMap(document => document.identity.dimensions[dimension] ?? []),
          ...dimension === "locale" && policy.locales ? policy.locales : [], ...dimension === "version" ? scopeVersions : []])].sort(natural)
        return values.length < 2 ? [] : [{ dimension, choices: values.map(value => choice(page, dimension, value)) }]
      })
      return { current: mine, dimensions,
        editions: editions.length < 2 ? [] : editions.map(document => ({ document, dimensions: document.identity.dimensions, current: document.key === page.key })) }
    },

    /** Change one dimension of the page and keep the others, as a switcher's link does. */
    switch: (page: Document, dimension: string, value: string): EditionChoice => choice(page, dimension, value),

    /**
     * The edition of a document for a reader's context, such as `{ version: "v1", locale: "de" }`. Dimensions the
     * context leaves out take the project's defaults, then the first edition's values. A context never silently gets
     * another edition: a missing translation falls back only under `fallbackToDefaultLocale`, a missing version leads
     * only to that version's entry page, and otherwise the result is `unavailable` with what exists.
     */
    resolve(document: { scope: string; id: string }, context: Record<string, string> = {}): EditionResolution<Document> {
      const editions = editionsOf({ identity: document })
      if (!editions.length) return { status: "unavailable", available: [] }
      const defaults: Record<string, string> = { ...policy.defaultVersion ? { version: policy.defaultVersion } : {},
        ...policy.defaultLocale ? { locale: policy.defaultLocale } : {} }
      // An edition fits when it agrees with every requested dimension it has.
      const fits = (edition: Document, wanted: Record<string, string>) =>
        Object.entries(wanted).every(([key, value]) => !(key in edition.identity.dimensions) || edition.identity.dimensions[key] === value)
      const prefer = (candidates: Document[]) => candidates.find(edition => fits(edition, { ...defaults, ...context })) ?? candidates[0]
      const exact = editions.filter(edition => fits(edition, context))
      if (exact.length) return { status: "exact", document: prefer(exact)! }
      if (context.locale && policy.fallbackToDefaultLocale && policy.defaultLocale && context.locale !== policy.defaultLocale) {
        const originals = editions.filter(edition => fits(edition, { ...context, locale: policy.defaultLocale! }))
        if (originals.length) return { status: "fallback", document: prefer(originals)! }
      }
      if (context.version) {
        const homes = (byDocument.get(`${document.scope}/${policy.entry ?? "index"}`) ?? []).filter(home => fits(home, context))
        if (homes.length && document.id !== (policy.entry ?? "index")) return { status: "entry", document: prefer(homes)! }
      }
      return { status: "unavailable", available: editions }
    },
  }
}
export type Editions<Document extends NavigableDocument = NavigableDocument> = ReturnType<typeof createEditions<Document>>

/** The words edition parts show; `englishEditionText` is the default, and the site passes its locale's labels. */
export interface EditionText {
  /** A dimension's name: "Version", "Language". */
  dimension(name: string): string
  /** A value as readers know it: a language by its own name. */
  value(dimension: string, value: string): string
  /** A value without an edition: "v1 (unavailable)". */
  unavailable(value: string): string
  /** A missing translation that opens the original: "Deutsch (in English)". */
  fallback(value: string, original: string): string
  /** The list of every combination. */
  allEditions: string
}

/** A language by its own name ("Français" for fr); anything else as written. */
export function languageName(locale: string) {
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(locale)
    return name && name !== locale ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1) : locale
  } catch {
    return locale
  }
}
export const englishEditionText: EditionText = {
  dimension: name => name === "version" ? "Version" : name === "locale" ? "Language" : name.charAt(0).toUpperCase() + name.slice(1).replace(/[-_.]+/g, " "),
  value: (dimension, value) => dimension === "locale" ? languageName(value) : value,
  unavailable: value => `${value} (unavailable)`,
  fallback: (value, original) => `${value} (in ${original})`,
  allEditions: "All editions",
}

/** One rendered element: what to render, its attributes and its text. Adapters spread `attrs` as they are. */
export interface EditionPart { element: "a" | "span"; attrs: Record<string, string | undefined>; text: string }

/**
 * The parts of edition switching, without a framework, as UI SDK's primitives give their parts: each part says which
 * element it is, its attributes (ARIA, `data-slot` names and state attributes to style with) and its text. A Solid,
 * React or any other adapter renders them; links and plain text only, so they work without JavaScript.
 *
 * - `root`: `data-slot="editions"`.
 * - `dimensions[]`: a `nav` labelled with the dimension's name (`data-slot="edition-dimension"`, `data-dimension`), and
 *   one choice per value: a link (`aria-current` on the page's own, `data-via` when it falls back or goes to an entry
 *   page) or, without an edition, plain text marked `data-unavailable`.
 * - `list`: every combination (`data-slot="edition-list"`), when the document has more than one edition.
 */
export function editionParts(state: EditionsState, text: EditionText = englishEditionText, order: readonly string[] = ["version", "locale"]) {
  const rank = (key: string) => { const index = order.indexOf(key); return index === -1 ? order.length : index }
  const ordered = (dimensions: Record<string, string>) => Object.entries(dimensions).sort(([left], [right]) => rank(left) - rank(right) || (left < right ? -1 : 1))
  return {
    root: { "data-slot": "editions" } as Record<string, string>,
    dimensions: state.dimensions.map(switcher => ({
      label: text.dimension(switcher.dimension),
      attrs: { "data-slot": "edition-dimension", "data-dimension": switcher.dimension, "aria-label": text.dimension(switcher.dimension) } as Record<string, string>,
      choices: switcher.choices.map((choice): EditionPart => {
        const name = text.value(switcher.dimension, choice.value)
        if (!choice.route) return { element: "span", attrs: { "data-slot": "edition-choice", "data-unavailable": "" }, text: text.unavailable(name) }
        return { element: "a", text: choice.via === "fallback" ? text.fallback(name, text.value("locale", choice.fallback!)) : name,
          attrs: { "data-slot": "edition-choice", href: choice.route, "aria-current": choice.current ? "page" : undefined,
            // A fallback opens the original, so it names the original's language.
            hreflang: switcher.dimension === "locale" ? choice.fallback ?? choice.value : undefined, "data-via": choice.via } }
      }),
    })),
    list: state.editions.length > 1 ? {
      summary: text.allEditions,
      attrs: { "data-slot": "edition-list" } as Record<string, string>,
      items: state.editions.map((edition): EditionPart => ({ element: "a",
        text: ordered(edition.dimensions).map(([key, value]) => `${text.dimension(key)}: ${text.value(key, value)}`).join(" · "),
        attrs: { href: edition.document.route, "aria-current": edition.current ? "page" : undefined, hreflang: edition.dimensions.locale } })),
    } : undefined,
  }
}
