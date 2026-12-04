import { availableForContext, localeDimension, localizedTitles } from "@docs-sdk-dev/reader"
import { createEditions, type Document, type Editions } from "@docs-sdk-dev/core"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { clientLabelKeys, createThemeLabelReader } from "@docs-sdk-dev/web/labels"
import type { ThemeLabelOverrides } from "@docs-sdk-dev/web/internal/theme-labels"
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
      editions: site.editions,
    })
    editionModels.set(documents, editionModel)
  }
  const reading = {
    ...Object.fromEntries(
      Object.entries({
        ...site.editions?.axes,
      }).flatMap(([name, preference]) =>
        preference.default === undefined ? [] : [[name, preference.default]],
      ),
    ),
    ...Object.fromEntries(
      editionModel.runtime.registry.definitions(document.identity).flatMap((axis) => {
        const fallback = axis.default ?? axis.values[0]
        return axis.kind === "preference" && fallback !== undefined ? [[axis.name, fallback]] : []
      }),
    ),
    ...Object.fromEntries(
      Object.entries(snapshot?.values ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
    ...site.renderContext,
    ...document.identity.dimensions,
  }
  const selected = document.contextVariants?.find(({ context }) =>
    availableForContext(context, reading),
  )
  if (selected) document = selected.document
  const applicable = availableForContext(canonicalDocument.availability, reading)
  const contextPage =
    site.contextPage ??
    site.contextPages?.find(({ context }) => availableForContext(context, reading))?.file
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
    Object.fromEntries(clientLabelKeys.map((key) => [key, labels[key]])),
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
    reading,
    applicable,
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
