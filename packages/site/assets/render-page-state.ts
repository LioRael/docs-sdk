import {
  matchesCondition,
  projectReadingChoices,
  selectContextProjection,
  localeDimension,
  localizedTitles,
  type RegisteredDimension,
} from "@docs-sdk-dev/reader"
import { createEditions, type Document, type Editions } from "@docs-sdk-dev/core"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { clientLabelKeys, createThemeLabelReader, englishLabels } from "@docs-sdk-dev/web/labels"
import type { ThemeLabelOverrides } from "@docs-sdk-dev/web/theme-labels"
import type { ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"

const builtInThemeLabels = createThemeLabelReader()
const siteThemeLabels = new WeakMap<
  ThemeLabelOverrides,
  ReturnType<typeof createThemeLabelReader>
>()
function readThemeLabels(locale: string, labels?: ThemeLabelOverrides) {
  if (!labels) return builtInThemeLabels(locale)
  let read = siteThemeLabels.get(labels)
  if (!read) siteThemeLabels.set(labels, (read = createThemeLabelReader(labels)))
  return read(locale)
}

// The browser includes the English defaults. Reuse the escaped overrides for each frozen label set.
const clientScripts = new WeakMap<typeof englishLabels, string | null>()
function clientLabelScript(labels: typeof englishLabels) {
  let script = clientScripts.get(labels)
  if (script === undefined) {
    const keys = clientLabelKeys.filter((key) => labels[key] !== englishLabels[key])
    script = keys.length
      ? JSON.stringify(Object.fromEntries(keys.map((key) => [key, labels[key]]))).replaceAll(
          "<",
          "\\u003c",
        )
      : null
    clientScripts.set(labels, script)
  }
  return script
}

type DimensionManifest = NonNullable<SitePageRenderInput["site"]["dimensionManifest"]>
type PageModels = {
  editions: Editions<Document>
  navigation: Map<string, ReturnType<typeof createDocumentPresenter>>
}
// The 404 shell shares the document list but receives no dimension manifest.
const pageModels = new WeakMap<
  readonly Document[],
  Map<DimensionManifest | undefined, PageModels>
>()
const publishedByKey = new WeakMap<
  DimensionManifest,
  ReadonlyMap<string, DimensionManifest["documents"][number]>
>()

/** Resolve the default selector list once, independently of Solid or React markup. */
export function siteDimensionSelectors(
  document: Document,
  definitions: readonly RegisteredDimension[],
  selectors: readonly string[] | undefined,
  fallback: readonly string[] = [],
) {
  const inline = new Set(
    definitions.flatMap(({ name, owner, kind, contextKey }) =>
      owner.kind === "document" &&
      kind === "preference" &&
      contextKey &&
      document.sections.some(({ artifacts }) =>
        artifacts.some(({ html }) => html.includes(`data-docs-bound-key="${contextKey}"`)),
      )
        ? [name]
        : [],
    ),
  )
  return {
    names: [...new Set(selectors ?? fallback)].filter((name) => !inline.has(name)),
    inline,
  }
}

export const privatePageHistoryScript =
  'addEventListener("pagehide",()=>{document.documentElement.style.display="none"});addEventListener("pageshow",event=>{if(event.persisted)location.reload()});'

export function resolvePageState(
  document: Document,
  documents: Document[],
  site: SitePageRenderInput["site"],
  snapshot?: ContextSnapshot,
) {
  const canonicalDocument = document
  let byManifest = pageModels.get(documents)
  if (!byManifest) pageModels.set(documents, (byManifest = new Map()))
  const manifest = site.dimensionManifest
  let models = byManifest.get(manifest)
  if (!models) {
    models = {
      editions: createEditions(documents, {
        dimensions: site.dimensions,
        declarations: manifest?.dimensionDeclarations,
        dimensionPlacements: manifest?.dimensionPlacements,
        editions: site.editions,
      }),
      navigation: new Map(),
    }
    byManifest.set(manifest, models)
  }
  const editionModel = models.editions
  const nameOf = (id: string) => site.context?.dimensionSelection?.names[id] ?? id
  const input = {
    edition: document.identity.dimensions,
    requested: {
      ...Object.fromEntries(
        Object.entries(snapshot?.requested ?? {}).flatMap(([id, value]) =>
          typeof value === "string" ? [[nameOf(id), value]] : [],
        ),
      ),
      ...site.renderContext,
    },
    persisted: Object.fromEntries(
      Object.entries(snapshot?.persisted ?? {}).map(([id, value]) => [nameOf(id), value]),
    ),
    locked: document.contextScope?.values,
  }
  const dimensionState = editionModel.runtime.inspect(document.identity, input)
  const reading = dimensionState.effective
  const selected = selectContextProjection(
    document.contextVariants ?? [],
    reading,
    document.contextDefaults,
  )
  if (selected) document = selected.document
  const applicable =
    dimensionState.status !== "unavailable" &&
    matchesCondition(canonicalDocument.availability, reading)
  let published = manifest && publishedByKey.get(manifest)
  if (manifest && !published) {
    published = new Map(manifest.documents.map((page) => [page.key, page]))
    publishedByKey.set(manifest, published)
  }
  const publishedPage = published?.get(document.key)
  const markdownHref =
    applicable && !site.auth?.status && !site.auth?.search
      ? "/" +
        (selectContextProjection(
          publishedPage?.contextVariants ?? [],
          reading,
          publishedPage?.contextDefaults,
        )?.markdown ?? `content${document.route}index.md`)
      : undefined
  const contextPage =
    site.contextPage ??
    selectContextProjection(site.contextPages ?? [], reading, site.contextPageDefault)?.file
  const localeKey = localeDimension(site.editions)
  const pageLocale = document.identity.dimensions[localeKey]
  const lang = pageLocale ?? site.editions?.defaultLocale ?? "en"
  // An explicit script subtag takes precedence for languages written in several scripts.
  let direction: "ltr" | "rtl" = "ltr"
  try {
    const script = new Intl.Locale(lang).maximize().script
    if (script && /^(?:Adlm|Arab|Hebr|Mand|Nkoo|Rohg|Samr|Syrc|Thaa)$/.test(script))
      direction = "rtl"
  } catch {
    // Sites can use a custom locale identifier outside BCP 47.
  }
  const labels = readThemeLabels(lang, site.labels)
  const byLocale = models.navigation
  const locale = pageLocale ?? ""
  let navigator = byLocale.get(locale)
  if (!navigator)
    byLocale.set(
      locale,
      (navigator = createDocumentPresenter(
        documents,
        {
          labels: localizedTitles(site.titles, pageLocale, site.editions?.defaultLocale),
          views: site.navigationViews,
          declarations: site.dimensionManifest?.dimensionDeclarations,
          dimensionPlacements: site.dimensionManifest?.dimensionPlacements,
          dimensions: site.dimensions,
          editions: site.editions,
        },
        site.outlineView,
      )),
    )
  const { navigation, outline } = navigator(document, reading)
  function entryEdition(
    name: string,
    entry: NonNullable<import("@docs-sdk-dev/web/theme").ThemeDimensionOptions["entry"]>,
  ) {
    const axis = dimensionState.definitions.find((axis) => axis.name === name)
    if (axis?.kind !== "edition" || !editionModel.of({ identity: entry.document }).length)
      return undefined

    const values =
      axis.when || axis.valueConditions ? (dimensionState.available[name] ?? []) : axis.values
    return {
      dimension: name,
      label: axis.label,
      choices: values.map((value) => {
        const resolved = editionModel.resolve(entry.document, {
          ...reading,
          ...document.identity.dimensions,
          [localeKey]: pageLocale ?? site.editions?.axes?.[localeKey]?.default ?? lang,
          [name]: value,
        })
        const route =
          resolved.status === "exact" && resolved.document.identity.dimensions[name] === value
            ? resolved.document.route
            : undefined
        return { value, route, current: false, ...(route && { via: "entry" as const }) }
      }),
    }
  }
  return {
    entryEdition,
    canonicalDocument,
    document,
    editionModel,
    dimensionState,
    dimensionRequest: input,
    reading,
    applicable,
    markdownHref,
    contextPage,
    localeKey,
    pageLocale,
    lang,
    direction,
    labels,
    clientLabels: clientLabelScript(labels),
    navigation,
    outline,
  }
}

export function pageContextAttributes(
  document: Document,
  site: SitePageRenderInput["site"],
  contextPage?: string,
  markdownHref?: string,
  snapshot?: ContextSnapshot,
) {
  const manifest = site.dimensionManifest
  const preferences = manifest && projectReadingChoices(manifest.dimensionDeclarations)
  const selectionPolicy = site.context?.dimensionSelection?.policy
  const inlinePreferences =
    selectionPolicy &&
    projectReadingChoices([
      { owner: { kind: "project" }, source: "", definitions: selectionPolicy.dimensions },
    ])
  const hasInlinePreferences =
    preferences &&
    inlinePreferences &&
    Object.keys(preferences).length === Object.keys(inlinePreferences).length &&
    Object.entries(preferences).every(
      ([name, choice]) => JSON.stringify(choice) === JSON.stringify(inlinePreferences[name]),
    )
  const motion = document.presentation?.motion ?? site.motion
  return {
    "data-docs-markdown": markdownHref,
    "data-docs-context-page": contextPage,
    "data-docs-dimensions": manifest ? "" : undefined,
    "data-docs-context-bridge": site.context ? "" : undefined,
    "data-docs-context-identity": site.context ? JSON.stringify(document.identity) : undefined,
    "data-docs-context-snapshot": snapshot ? JSON.stringify(snapshot) : undefined,
    "data-docs-persistence-id": site.persistenceId,
    "data-docs-motion":
      motion === undefined ? "context" : motion ? JSON.stringify(motion) : undefined,
    "data-docs-default-context-motion-off": site.motion === false && motion ? "" : undefined,
    "data-docs-motion-template":
      motion && motion.on.includes("template-navigation") ? document.template?.id : undefined,
    "data-docs-preferences":
      preferences && !hasInlinePreferences ? JSON.stringify(preferences) : undefined,
    "data-docs-edition": Object.keys(document.identity.dimensions).length
      ? JSON.stringify(document.identity.dimensions)
      : undefined,
    "data-docs-edition-manager": document.identity.dimensions.packageManager,
  }
}
