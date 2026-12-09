import { createLocaleResolver, localeGroupKey } from "./locale-editions.js"
import type { Context, Resolution } from "./semantic.js"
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
export interface EditionSwitcher {
  dimension: string
  role?: "locale"
  label?: string
  choices: EditionChoice[]
}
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
  | { status: "unavailable" | "ambiguous"; available: Document[] }

export interface EditionsOptions {
  /** Dimension order; defaults to version, then locale, others alphabetically. */
  dimensions?: readonly string[]
  /** The project's edition policy. */
  declarations?: readonly DimensionDeclaration[]
  dimensionPlacements?: Readonly<Record<string, Context>>
  persistence?: PersistenceRuntime
  editions?: EditionPolicy
}

const order = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
/** Values sort as people read them: v2 before v10. */
const natural = (left: string, right: string) => left.localeCompare(right, "en", { numeric: true })
export { resolveDocumentContext } from "@docs-sdk-dev/reader"
import {
  createDimensionRuntime,
  dimensionValueIds,
  localeDimension,
  type DimensionDeclaration,
  type PersistenceRuntime,
  resolveDocumentContext,
} from "@docs-sdk-dev/reader"

export function createEditions<Document extends NavigableDocument>(
  documents: readonly Document[],
  options: EditionsOptions = {},
) {
  const policy = options.editions ?? {}
  const dimensionOrder = options.dimensions ?? ["version", localeDimension(policy)]
  const rank = (key: string) => {
    const index = dimensionOrder.indexOf(key)
    return index === -1 ? dimensionOrder.length : index
  }
  const runtime = createDimensionRuntime(
    {
      documents,
      dimensionDeclarations: options.declarations,
      dimensionPlacements: options.dimensionPlacements,
      dimensionPolicy: { ...policy, axes: policy.axes ?? {}, order: dimensionOrder },
    },
    { persistence: options.persistence },
  )
  const localeKey = runtime.registry.localeKey
  const localeFor = createLocaleResolver(
    documents,
    localeKey,
    policy.axes?.[localeKey]?.default ?? policy.defaultLocale,
  )
  function choiceLocale(page: NavigableDocument, selected: NavigableDocument) {
    return (
      selected.identity.dimensions[localeKey] ??
      (localeGroupKey(page, localeKey) === localeGroupKey(selected, localeKey)
        ? localeFor(selected)
        : undefined)
    )
  }
  function displayDimensions(page: NavigableDocument) {
    const { dimensions } = page.identity
    const locale = localeFor(page)
    return locale && dimensions[localeKey] === undefined
      ? { ...dimensions, [localeKey]: locale }
      : dimensions
  }
  const versionsOf = new Map<string, Set<string>>()
  for (const document of documents) {
    if (document.identity.dimensions.version !== undefined) {
      const versions = versionsOf.get(document.identity.scope) ?? new Set<string>()
      versions.add(document.identity.dimensions.version)
      versionsOf.set(document.identity.scope, versions)
    }
  }
  const editionsOf = (page: { identity: { scope: string; id: string } }) =>
    runtime.registry.editions(page.identity)
  const axes = policy.axes ?? {}
  const configured = (page: NavigableDocument, key: string) => {
    if (!options.declarations?.length) return Object.hasOwn(axes, key) ? axes[key] : undefined
    return runtime.registry
      .definitions(page.identity)
      .find(
        (axis) =>
          axis.name === key &&
          axis.kind === "edition" &&
          axis.sources.some((source) => source !== "editions" && source !== "edition identity"),
      )
  }

  function explain(
    document: { scope: string; id: string },
    requested: Context = {},
    allowEntry = true,
  ) {
    const editions = editionsOf({ identity: document })
    const strict = resolveDocumentContext(editions, requested)
    const state = runtime.inspect(document, { requested })
    const attempts: {
      policy: "requested" | "default-locale" | "dimension-fallback" | "entry"
      context: Context
      match: Resolution<Document>["status"]
      selectedByOrder: boolean
    }[] = [
      {
        policy: "requested",
        context: state.effective,
        match: resolveDocumentContext(editions, state.effective).status,
        selectedByOrder: false,
      },
    ]
    function navigate(): EditionResolution<Document> {
      if (state.document) {
        if (state.status !== "fallback") return { status: "exact", document: state.document }
        attempts.push({
          policy:
            state.reasons.every((r) => r.key === localeKey) && policy.fallbackToDefaultLocale
              ? "default-locale"
              : "dimension-fallback",
          context: state.resolved,
          match: "exact",
          selectedByOrder: false,
        })
        return { status: "fallback", document: state.document }
      }
      if (state.status === "ambiguous")
        return {
          status: "ambiguous",
          available: editions.filter((page) =>
            state.candidates?.includes(page.identity.dimensions),
          ),
        }
      if (
        editions.length &&
        allowEntry &&
        requested.version &&
        document.id !== (policy.entry ?? "index")
      ) {
        const entry = runtime.inspect(
          { scope: document.scope, id: policy.entry ?? "index" },
          { requested },
        )
        attempts.push({
          policy: "entry",
          context: entry.effective,
          match: entry.document
            ? "exact"
            : entry.status === "ambiguous"
              ? "ambiguous"
              : "unsupported-context",
          selectedByOrder: false,
        })
        if (entry.document) return { status: "entry", document: entry.document }
      }
      return { status: "unavailable", available: [...editions] }
    }
    return { requested, strict, attempts, resolution: navigate() }
  }

  function choice(
    page: NavigableDocument,
    dimension: string,
    value: string,
    context: Context = {},
  ): EditionChoice {
    const mine = page.identity.dimensions
    const current = dimension === localeKey ? localeFor(page) : mine[dimension]
    const result = { value, current: current === value }
    const axis = configured(page, dimension)
    if (
      !axis &&
      !Object.hasOwn(mine, dimension) &&
      !editionsOf(page).some((candidate) => Object.hasOwn(candidate.identity.dimensions, dimension))
    )
      return result
    if (axis) {
      if (axis.values && !dimensionValueIds(axis.values).includes(value)) return result
      const selection = runtime.inspect(page.identity, {
        requested: { ...context, ...mine, [dimension]: value },
      })
      const { document } = selection
      if (!document?.route || selection.reasons.some((reason) => reason.key !== dimension))
        return result
      const { route } = document
      const resolved =
        dimension === localeKey ? choiceLocale(page, document) : selection.resolved[dimension]
      const fallback =
        axis.fallback ?? (policy.fallbackToDefaultLocale ? policy.defaultLocale : undefined)
      const viaFallback =
        selection.status === "fallback" ||
        (dimension === localeKey &&
          fallback !== undefined &&
          resolved === fallback &&
          resolved !== value)
      if (resolved === undefined || (dimension === localeKey && resolved !== value && !viaFallback))
        return result
      return viaFallback
        ? { ...result, route, via: "fallback", fallback: resolved }
        : { ...result, route }
    }
    const { resolution } = explain(
      page.identity,
      { ...context, ...mine, [dimension]: value },
      dimension === "version",
    )
    if (!("document" in resolution)) return result
    const resolved = dimension === localeKey ? choiceLocale(page, resolution.document) : undefined
    const localeFallback =
      dimension === localeKey &&
      policy.fallbackToDefaultLocale &&
      resolved !== undefined &&
      resolved !== value &&
      resolved === policy.defaultLocale
    if (dimension === localeKey && resolved !== value && !localeFallback) return result
    return {
      ...result,
      route: resolution.document.route,
      ...(resolution.status === "fallback" || localeFallback
        ? { via: "fallback" as const, fallback: policy.defaultLocale }
        : resolution.status === "entry"
          ? { via: "entry" as const }
          : {}),
    }
  }
  return {
    runtime,
    /** Every edition of the page's document, in document order. */
    of: (page: { identity: { scope: string; id: string } }) => editionsOf(page),

    /** What switchers and edition lists show for a page. */
    state(page: Document, context?: Context): EditionsState<Document> {
      const editions = editionsOf(page).length ? editionsOf(page) : [page]
      const mine = displayDimensions(page)
      const dependencyChoices = runtime.registry
        .definitions(page.identity)
        .some((axis) => axis.kind === "edition" && (axis.when || axis.valueConditions))
        ? runtime.inspect(page.identity, { requested: context, edition: page.identity.dimensions })
            .available
        : undefined
      const scopeVersions = [...(versionsOf.get(page.identity.scope) ?? [])]
      // Offered locales, or other versions of the section, make a switcher even for a page with one edition.
      const versioned = mine.version !== undefined && scopeVersions.length > 1
      const offered =
        (!!policy.locales && mine[localeKey] !== undefined) ||
        Object.keys(mine).some((key) => configured(page, key)?.values?.length)
      const names =
        editions.length < 2 && !offered && !versioned
          ? []
          : [
              ...new Set([
                ...editions.flatMap((document) => Object.keys(document.identity.dimensions)),
                ...(versioned ? ["version"] : []),
              ]),
            ].sort((left, right) => rank(left) - rank(right) || order(left, right))
      const dimensions = names.flatMap((dimension) => {
        // Versions are those the section publishes; languages are the page's own, plus the ones the project offers.
        const axis = configured(page, dimension)
        const values =
          (axis?.values && dimensionValueIds(axis.values)) ??
          [
            ...new Set([
              ...editions.flatMap((document) => displayDimensions(document)[dimension] ?? []),
              ...(dimension === localeKey && policy.locales ? policy.locales : []),
              ...(dimension === "version" ? scopeVersions : []),
            ]),
          ].sort(natural)
        const offered =
          axis?.when || (axis && "valueConditions" in axis && axis.valueConditions)
            ? (dependencyChoices?.[dimension] ?? [])
            : values
        return offered.length < 2
          ? []
          : [
              {
                dimension,
                ...(dimension === localeKey &&
                  localeKey !== "locale" && { role: "locale" as const }),
                ...(axis?.label && { label: axis.label }),
                choices: offered.map((value) => choice(page, dimension, value, context)),
              },
            ]
      })
      return {
        current: mine,
        dimensions,
        editions:
          editions.length < 2
            ? []
            : editions.map((document) => ({
                document,
                dimensions: displayDimensions(document),
                current: document.key === page.key,
              })),
      }
    },

    /** Change one dimension of the page and keep the others, as a switcher's link does. */
    switch: (page: Document, dimension: string, value: string, context?: Context): EditionChoice =>
      choice(page, dimension, value, context),

    /**
     * The edition of a document for a reader's context, such as `{ version: "v1", locale: "de" }`. Dimensions the
     * context leaves out take the project's defaults. Incomparable published matches report ambiguity. A context never silently gets
     * another edition: a missing translation falls back only under `fallbackToDefaultLocale`, a missing version leads
     * only to that version's entry page, and otherwise the result is `unavailable` with what exists.
     */
    explain,
    resolve(
      document: { scope: string; id: string },
      context: Context = {},
    ): EditionResolution<Document> {
      return explain(document, context).resolution
    },
  }
}
export type Editions<Document extends NavigableDocument = NavigableDocument> = ReturnType<
  typeof createEditions<Document>
>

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
  if (locale.toLowerCase() === "zh-cn") return "简体中文"
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(locale)
    return name && name !== locale
      ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
      : locale
  } catch {
    return locale
  }
}
export const englishEditionText: EditionText = {
  dimension: (name) =>
    name === "version"
      ? "Version"
      : name === "locale"
        ? "Language"
        : name.charAt(0).toUpperCase() + name.slice(1).replace(/[-_.]+/g, " "),
  value: (dimension, value) => (dimension === "locale" ? languageName(value) : value),
  unavailable: (value) => `${value} (unavailable)`,
  fallback: (value, original) => `${value} (in ${original})`,
  allEditions: "All editions",
}

/** One rendered element: what to render, its attributes and its text. Adapters spread `attrs` as they are. */
export interface EditionPart {
  element: "a" | "span"
  attrs: Record<string, string | undefined>
  text: string
}

export function editionChoiceText(
  dimension: string,
  choice: EditionChoice,
  text: EditionText = englishEditionText,
) {
  const name = text.value(dimension, choice.value)
  if (!choice.route) return text.unavailable(name)
  return choice.via === "fallback" && choice.fallback !== undefined
    ? text.fallback(name, text.value(dimension, choice.fallback))
    : name
}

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
export function editionParts(
  state: Pick<EditionsState, "dimensions"> &
    Partial<Pick<EditionsState, "current">> & {
      editions: readonly (Omit<EditionsState["editions"][number], "document"> & {
        document: { route: string; title?: string }
      })[]
    },
  text: EditionText = englishEditionText,
  order: readonly string[] = ["version", "locale"],
) {
  const localeKey = state.dimensions.find(({ role }) => role === "locale")?.dimension ?? "locale"
  const semantic = (key: string) => (key === localeKey ? "locale" : key)
  const rank = (key: string) => {
    const index = order.indexOf(key)
    return index === -1 ? order.length : index
  }
  const ordered = (dimensions: Record<string, string>) =>
    Object.entries(dimensions).sort(
      ([left], [right]) => rank(left) - rank(right) || (left < right ? -1 : 1),
    )
  return {
    root: { "data-slot": "editions" } as Record<string, string>,
    dimensions: state.dimensions.map((switcher) => ({
      label: switcher.label ?? text.dimension(semantic(switcher.dimension)),
      attrs: {
        "data-slot": "edition-dimension",
        "data-dimension": switcher.dimension,
        "aria-label": switcher.label ?? text.dimension(semantic(switcher.dimension)),
      } as Record<string, string>,
      choices: switcher.choices.map((choice): EditionPart => {
        const label = editionChoiceText(semantic(switcher.dimension), choice, text)
        if (!choice.route)
          return {
            element: "span",
            attrs: { "data-slot": "edition-choice", "data-unavailable": "" },
            text: label,
          }
        return {
          element: "a",
          text: label,
          attrs: {
            "data-slot": "edition-choice",
            href: choice.route,
            "aria-current": choice.current ? "page" : undefined,
            // A fallback opens the original, so it names the original's language.
            hreflang:
              switcher.dimension === localeKey ? (choice.fallback ?? choice.value) : undefined,
            "data-via": choice.via,
          },
        }
      }),
    })),
    list:
      state.editions.length > 1
        ? {
            summary: text.allEditions,
            attrs: { "data-slot": "edition-list" } as Record<string, string>,
            items: state.editions.map((edition): EditionPart => ({
              element: "a",
              text:
                ordered(edition.dimensions)
                  .map(
                    ([key, value]) =>
                      `${text.dimension(semantic(key))}: ${text.value(semantic(key), value)}`,
                  )
                  .join(" · ") ||
                edition.document.title ||
                edition.document.route,
              attrs: {
                href: edition.document.route,
                "aria-current": edition.current ? "page" : undefined,
                hreflang: edition.dimensions[localeKey],
              },
            })),
          }
        : undefined,
  }
}
