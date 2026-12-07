import {
  matchesCondition,
  projectReadingChoices,
  selectContextProjection,
  localeDimension,
  localizedTitles,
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

// One grouping per document list, reused for every page of the build.
// One navigation per page locale, since section titles may differ by language.
const navigations = new WeakMap<
  readonly Document[],
  Map<string, ReturnType<typeof createDocumentPresenter>>
>()

const editionModels = new WeakMap<readonly Document[], Editions<Document>>()
type DimensionManifest = NonNullable<SitePageRenderInput["site"]["dimensionManifest"]>
const publishedByKey = new WeakMap<
  DimensionManifest,
  ReadonlyMap<string, DimensionManifest["documents"][number]>
>()

export const privatePageHistoryScript =
  'addEventListener("pagehide",()=>{document.documentElement.style.display="none"});addEventListener("pageshow",event=>{if(event.persisted)location.reload()});'

export function resolvePageState(
  document: Document,
  documents: Document[],
  site: SitePageRenderInput["site"],
  snapshot?: ContextSnapshot,
) {
  const canonicalDocument = document
  // Edition switching is Core's Editions primitive; this adapter only renders its parts.
  let editionModel = editionModels.get(documents)
  if (!editionModel) {
    editionModel = createEditions(documents, {
      dimensions: site.dimensions,
      declarations: site.dimensionManifest?.dimensionDeclarations,
      dimensionPlacements: site.dimensionManifest?.dimensionPlacements,
      editions: site.editions,
    })
    editionModels.set(documents, editionModel)
  }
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
  const manifest = site.dimensionManifest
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
  const clientLabels = JSON.stringify(
    Object.fromEntries(
      clientLabelKeys
        .filter((key) => !key.startsWith("exampleTrace") || labels[key] !== englishLabels[key])
        .map((key) => [key, labels[key]]),
    ),
  )
  let byLocale = navigations.get(documents)
  if (!byLocale) navigations.set(documents, (byLocale = new Map()))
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
  return {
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
    clientLabels,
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
  return {
    "data-docs-markdown": markdownHref,
    "data-docs-context-page": contextPage,
    "data-docs-dimensions": manifest ? "" : undefined,
    "data-docs-context-bridge": site.context ? JSON.stringify(site.context) : undefined,
    "data-docs-context-identity": site.context ? JSON.stringify(document.identity) : undefined,
    "data-docs-context-snapshot": snapshot ? JSON.stringify(snapshot) : undefined,
    "data-docs-persistence-id": site.persistenceId,
    "data-docs-preferences":
      preferences && !hasInlinePreferences ? JSON.stringify(preferences) : undefined,
    "data-docs-edition": Object.keys(document.identity.dimensions).length
      ? JSON.stringify(document.identity.dimensions)
      : undefined,
    "data-docs-edition-manager": document.identity.dimensions.packageManager,
  }
}
