import { createLocaleResolver } from "./locale-editions.js"
import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"
import { canonicalJson } from "./semantic.js"
import type { Document } from "./model.js"
import { editSource, localeAlternates } from "./navigation.js"

export interface SocialImage {
  url: string
  alt?: string
  width?: number
  height?: number
  type?: string
}

export interface GeneratedImageInput {
  generate: string
  renderer?: string
  width?: number
  height?: number
  alt?: string
  props?: Readonly<Record<string, JsonValue>>
  fallback?: string | SocialImage
  mode?: "auto" | "static" | "dynamic"
  failure?: "warn" | "error"
}

export interface GeneratedImage extends Omit<GeneratedImageInput, "fallback"> {
  width: number
  height: number
  alt: string
  fallback?: SocialImage
}

export type OgImageInput = string | SocialImage | GeneratedImageInput | null
export interface MetadataSelector {
  scope?: string
  document?: string
  context?: Readonly<Record<string, string>>
}
export interface MetadataInput {
  title?: string | { template?: string; default?: string; absolute?: string } | null
  description?: string | null
  canonical?: string | null
  openGraph?: {
    title?: string | null
    description?: string | null
    siteName?: string | null
    type?: "website" | "article"
    image?: OgImageInput
  } | null
  twitter?: {
    card?: "summary" | "summary_large_image"
    title?: string | null
    description?: string | null
    image?: string | SocialImage | null
    site?: string | null
    creator?: string | null
  } | null
  indexing?:
    | boolean
    | {
        latestVersion?: boolean
        include?: readonly MetadataSelector[]
        exclude?: readonly MetadataSelector[]
      }
    | null
  robots?: {
    follow?: boolean
    archive?: boolean
    disallow?: readonly string[]
    allow?: readonly string[]
  } | null
  jsonLd?: false | readonly JsonValue[] | null
}

export interface MetadataLayer extends MetadataSelector {
  source: string
  value: MetadataInput
  priority?: number
  convention?: boolean
  /** A colocated declaration can follow an authored file whose public ID or scope was overridden. */
  documentSource?: string
  directorySource?: string
}

export interface ResolvedMetadata {
  title: string
  description?: string
  canonical?: string
  alternates: readonly { language: string; url: string }[]
  robots: { index: boolean; follow: boolean; archive: boolean }
  openGraph?: {
    title: string
    description?: string
    url?: string
    siteName?: string
    type: "website" | "article"
    locale?: string
    alternateLocales?: readonly string[]
    image?: SocialImage
  }
  twitter?: {
    card: "summary" | "summary_large_image"
    title: string
    description?: string
    site?: string
    creator?: string
    image?: SocialImage
  }
  jsonLd?: readonly JsonValue[]
}

export interface MetadataDiagnostic {
  code: string
  message: string
  source?: string
}

interface Resolution {
  metadata: ResolvedMetadata
  sources: Record<string, string>
  layers: readonly string[]
  diagnostics: MetadataDiagnostic[]
  image?: { generated: GeneratedImage; source: string; twitterInherits: boolean }
}

type ResolveOptions = {
  site: { name: string; root?: string; image?: string }
  documents: readonly Document[]
  layers?: readonly MetadataLayer[]
  latestVersion?: string
  defaultLocale?: string
  localeDimension?: string
  imageUrl?: (url: string, source: string, document: Document) => string | undefined
}

const sort = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const routeUrl = (root: string, route: string) => root + route
const normalizeScope = (scope: string) => scope.replace(/^\/+|\/+$/g, "")
const relativeTo = (document: Document) =>
  document.metadataSource ?? editSource(document) ?? document.provenance[0]?.source ?? ""
const validLocale = (locale: string) => /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(locale)
export function metadataDocumentSourceStem(source: string) {
  const stem = source.replace(/(?:\.mdx?|(?:\.doc)?\.json|\.tsx?)$/, "")
  return source !== stem ? stem : undefined
}

export function matchesMetadataSelector(selector: MetadataSelector, document: Document) {
  const { scope, id, dimensions } = document.identity
  const path = normalizeScope(selector.scope ?? "")
  const route = normalizeScope(document.route)
  const source = document.origin?.authored ?? relativeTo(document)
  const localDocument = "documentSource" in selector && selector.documentSource
  const localDirectory = "directorySource" in selector && selector.directorySource
  return (
    (!path ||
      (typeof localDirectory === "string" && source.startsWith(localDirectory + "/")) ||
      [scope, route].some((value) => value === path || value.startsWith(path + "/"))) &&
    (typeof localDocument === "string"
      ? metadataDocumentSourceStem(source) === localDocument
      : !selector.document ||
        [document.key, id, document.route, scope + "/" + id].includes(selector.document)) &&
    Object.entries(selector.context ?? {}).every(([key, value]) => dimensions[key] === value)
  )
}

function layerPrecedence(a: MetadataLayer, b: MetadataLayer) {
  return (
    Number(Boolean(a.document)) - Number(Boolean(b.document)) ||
    Object.keys(a.context ?? {}).length - Object.keys(b.context ?? {}).length ||
    normalizeScope(a.scope ?? "")
      .split("/")
      .filter(Boolean).length -
      normalizeScope(b.scope ?? "")
        .split("/")
        .filter(Boolean).length ||
    (a.priority ?? 0) - (b.priority ?? 0) ||
    Number(Boolean(b.convention)) - Number(Boolean(a.convention))
  )
}

const compareLayers = (a: MetadataLayer, b: MetadataLayer) =>
  layerPrecedence(a, b) || sort(a.source, b.source)

export function nonPublicMetadata(title: string): ResolvedMetadata {
  return { title, alternates: [], robots: { index: false, follow: false, archive: false } }
}

function externalUrl(value: string) {
  try {
    const url = new URL(value)
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : undefined
  } catch {
    return undefined
  }
}

function mergedLayers(
  layers: readonly MetadataLayer[],
  diagnose?: (code: string, message: string, source?: string) => void,
) {
  const fields = new Map<string, { value: unknown; source: string; layer: MetadataLayer }>()
  const staticDefaults: { value: string | SocialImage; source: string }[] = []
  function assign(field: string, value: unknown, layer: MetadataLayer, check = true) {
    const previous = fields.get(field)
    if (
      check &&
      previous &&
      previous.source !== layer.source &&
      layerPrecedence(previous.layer, layer) === 0 &&
      canonicalJson(previous.value) !== canonicalJson(value)
    )
      diagnose?.(
        "DOCS_METADATA_CONFLICT",
        `Both ${previous.source} and ${layer.source} set ${field} at the same precedence. Set an explicit priority or narrow a selector.`,
        layer.source,
      )
    fields.set(field, { value, source: layer.source, layer })
  }
  for (const layer of layers) {
    const { source, value } = layer
    for (const [key, entry] of Object.entries(value)) {
      if (entry === undefined) continue
      if (["openGraph", "twitter", "robots"].includes(key)) {
        if (entry === null) {
          for (const field of fields.keys()) if (field.startsWith(key + ".")) fields.delete(field)
          if (key === "openGraph") staticDefaults.length = 0
        }
        assign(key, entry, layer, entry === null || fields.get(key)?.value === null)
        if (entry && typeof entry === "object")
          for (const [subkey, value] of Object.entries(entry)) {
            if (value === undefined) continue
            assign(key + "." + subkey, value, layer)
            if (key === "openGraph" && subkey === "image" && value === null)
              staticDefaults.length = 0
            if (
              key === "openGraph" &&
              subkey === "image" &&
              value !== "auto" &&
              (typeof value === "string" || (value && typeof value === "object" && "url" in value))
            )
              staticDefaults.push({ value: value as string | SocialImage, source })
          }
      } else assign(key, entry, layer)
    }
  }
  return { fields, staticDefaults }
}

function versionGroup({ identity }: Document, localeKey: string) {
  const { version: _version, [localeKey]: _locale, ...group } = identity.dimensions
  return canonicalJson(group)
}

function latestVersions(documents: readonly Document[], localeKey: string) {
  const versions = new Map<string, string>()
  const compare = new Intl.Collator("en", { numeric: true }).compare
  for (const document of documents) {
    const version = document.identity.dimensions.version
    if (!version) continue
    const key = versionGroup(document, localeKey)
    const previous = versions.get(key)
    if (previous === undefined || compare(previous, version) < 0) versions.set(key, version)
  }
  return versions
}

/** Compute a single public route/indexing view before deriving crawler and card metadata. */
export function resolveMetadata(options: ResolveOptions) {
  const { site, documents, defaultLocale, localeDimension: localeKey = "locale" } = options
  const localeFor = createLocaleResolver(documents, localeKey, defaultLocale)
  const versions = options.latestVersion ? undefined : latestVersions(documents, localeKey)
  const raw = new Map<string, Resolution>()
  const layers = [
    ...(site.image
      ? [
          {
            source: "site.image",
            convention: true,
            priority: -1,
            value: { openGraph: { image: site.image } },
          },
        ]
      : []),
    ...(options.layers ?? []),
  ].sort(compareLayers)
  const routes = new Map(documents.map((document) => [document.route, document]))
  const structuredInputs = new Map<string, MetadataInput["jsonLd"]>()
  const rootDocument = routes.get("/")
  const exactLayers = new Map<string, MetadataLayer[]>()
  const generalLayers = layers.filter((layer) => {
    if (!layer.document || !layer.convention) return true
    const exact = exactLayers.get(layer.document)
    if (exact) exact.push(layer)
    else exactLayers.set(layer.document, [layer])
    return false
  })
  for (const document of documents) {
    const selected = [...generalLayers, ...(exactLayers.get(document.key) ?? [])]
      .filter((layer) => matchesMetadataSelector(layer, document))
      .sort(compareLayers)
    const authored = document.metadata
    if (authored)
      selected.push({
        source: relativeTo(document) || document.key,
        document: document.key,
        priority: Number.MAX_SAFE_INTEGER,
        value: authored,
      })
    const diagnostics: MetadataDiagnostic[] = []
    const diagnose = (code: string, message: string, source?: string) =>
      diagnostics.push({ code, message, ...(source && { source }) })
    const { fields, staticDefaults } = mergedLayers(selected, diagnose)
    const get = <T>(name: string) => fields.get(name)?.value as T | undefined
    const titleInput = get<MetadataInput["title"]>("title")
    const title =
      typeof titleInput === "string"
        ? titleInput
        : (titleInput?.absolute ??
          titleInput?.template?.replaceAll(
            "%s",
            () => document.title || titleInput.default || site.name,
          ) ??
          (document.title || titleInput?.default || site.name))
    const pageTitle =
      titleInput === undefined && site.name !== title ? title + " · " + site.name : title
    const authoredDescription = get<string | null>("description")
    const description =
      authoredDescription === null
        ? undefined
        : (authored?.description ??
          document.description ??
          authoredDescription ??
          documentExcerpt(document))
    const indexing = get<MetadataInput["indexing"]>("indexing")
    const version = document.identity.dimensions.version
    const latestVersion =
      version && (options.latestVersion ?? versions?.get(versionGroup(document, localeKey)))
    const index =
      indexing !== false &&
      (typeof indexing !== "object" ||
        !indexing ||
        ((!indexing.latestVersion || !version || !latestVersion || version === latestVersion) &&
          (!indexing.include ||
            indexing.include.some((selector) => matchesMetadataSelector(selector, document))) &&
          !indexing.exclude?.some((selector) => matchesMetadataSelector(selector, document))))
    const suppliedCanonical = get<string | null>("canonical")
    let canonical = site.root && routeUrl(site.root, document.route)
    if (suppliedCanonical === null) canonical = undefined
    if (suppliedCanonical && !site.root)
      diagnose(
        "DOCS_METADATA_CANONICAL",
        "Set site.url before overriding the canonical route.",
        fields.get("canonical")?.source,
      )
    if (suppliedCanonical && site.root) {
      const candidate = suppliedCanonical.startsWith("/")
        ? routeUrl(site.root, suppliedCanonical)
        : externalUrl(suppliedCanonical)
      if (
        candidate &&
        candidate.startsWith(site.root + "/") &&
        routes.has(candidate.slice(site.root.length))
      )
        canonical = candidate
      else
        diagnose(
          "DOCS_METADATA_CANONICAL",
          "Canonical must reference a public route in this publication.",
          fields.get("canonical")?.source,
        )
    }
    const locale = localeFor(document)
    const graph = get("openGraph") !== null
    const twitter = get("twitter") !== null && (graph || fields.has("twitter"))
    const graphDescription = get<string | null>("openGraph.description")
    const twitterDescription = get<string | null>("twitter.description")
    const imageUrl = (value: string | SocialImage, source: string): SocialImage | undefined => {
      const descriptor = typeof value === "string" ? { url: value } : value
      if (typeof descriptor.url !== "string") return undefined
      const external = externalUrl(descriptor.url)
      const path = options.imageUrl
        ? options.imageUrl(external ?? descriptor.url, source, document)
        : external
      if (!path) {
        diagnose(
          "DOCS_METADATA_IMAGE",
          "Social image is missing or outside the public resource boundary.",
          source,
        )
        return undefined
      }
      return { ...descriptor, url: path, alt: descriptor.alt ?? document.title }
    }
    const ogInput = graph ? get<OgImageInput>("openGraph.image") : undefined
    const source = fields.get("openGraph.image")?.source ?? ""
    const generation = ogInput === "auto" ? { generate: "documentation" } : ogInput
    const twitterImage = get<string | SocialImage | null>("twitter.image")
    const cardTitle = get<string>("openGraph.title") ?? document.title
    let image: Resolution["image"]
    let staticImage: SocialImage | undefined
    if (generation && typeof generation === "object" && "generate" in generation) {
      const inherited = staticDefaults.at(-1)
      const fallback = generation.fallback
        ? imageUrl(generation.fallback, source)
        : inherited && imageUrl(inherited.value, inherited.source)
      image = {
        source,
        generated: {
          ...generation,
          width: generation.width ?? 1200,
          height: generation.height ?? 630,
          alt: generation.alt ?? cardTitle,
          fallback,
        },
        twitterInherits: twitter && twitterImage === undefined,
      }
      staticImage = fallback
    } else if (ogInput !== "auto" && ogInput && (typeof ogInput === "string" || "url" in ogInput))
      staticImage = imageUrl(ogInput, source)
    const resolvedTwitter =
      twitterImage === undefined
        ? staticImage
        : twitterImage && imageUrl(twitterImage, fields.get("twitter.image")?.source ?? source)
    const structured = get<MetadataInput["jsonLd"]>("jsonLd")
    const type =
      get<"website" | "article">("openGraph.type") ??
      (document.route === "/" ? "website" : "article")
    const metadata: ResolvedMetadata = {
      title: pageTitle,
      description,
      canonical,
      alternates: [],
      robots: {
        index,
        follow: get<boolean>("robots.follow") !== false,
        archive: get<boolean>("robots.archive") !== false,
      },
      ...(graph && {
        openGraph: {
          title: cardTitle,
          description: graphDescription === null ? undefined : (graphDescription ?? description),
          url: canonical,
          siteName: get<string>("openGraph.siteName") ?? site.name,
          type,
          ...(locale && validLocale(locale) && { locale: locale.replaceAll("-", "_") }),
          image: staticImage,
        },
      }),
      ...(twitter && {
        twitter: {
          card:
            get<"summary" | "summary_large_image">("twitter.card") ??
            (resolvedTwitter ? "summary_large_image" : "summary"),
          title: get<string>("twitter.title") ?? cardTitle,
          description:
            twitterDescription === null
              ? undefined
              : (twitterDescription ??
                (graphDescription === null ? undefined : (graphDescription ?? description))),
          site: get<string>("twitter.site") ?? undefined,
          creator: get<string>("twitter.creator") ?? undefined,
          image: resolvedTwitter || undefined,
        },
      }),
    }
    structuredInputs.set(document.key, structured)
    raw.set(document.key, {
      metadata,
      sources: Object.fromEntries([...fields].map(([name, field]) => [name, field.source])),
      layers: selected.map((layer) => layer.source),
      diagnostics,
      image,
    })
  }
  if (site.root) {
    // Check targets against the original result so conflicting chains are handled independently of page order.
    const canonicalTargets = new Set(
      documents.flatMap((document) => {
        const metadata = raw.get(document.key)!.metadata
        const own = routeUrl(site.root!, document.route)
        return metadata.robots.index && metadata.canonical === own ? [own] : []
      }),
    )
    for (const document of documents) {
      const record = raw.get(document.key)!
      const { metadata } = record
      const own = routeUrl(site.root, document.route)
      if (
        metadata.canonical &&
        metadata.canonical !== own &&
        !canonicalTargets.has(metadata.canonical)
      ) {
        record.diagnostics.push({
          code: "DOCS_METADATA_CANONICAL",
          message: "Canonical overrides must point to a self-canonical, indexable public document.",
          source: record.sources.canonical,
        })
        metadata.canonical = own
        if (metadata.openGraph) metadata.openGraph.url = own
      }
    }
  }
  for (const document of documents) {
    const { metadata } = raw.get(document.key)!
    const { canonical, description } = metadata
    const structured = structuredInputs.get(document.key)
    const locale = localeFor(document)
    const type = metadata.openGraph?.type ?? (document.route === "/" ? "website" : "article")
    if (!canonical && Array.isArray(structured)) metadata.jsonLd = structured
    if (canonical && structured !== false && structured !== null) {
      const stems = document.route.split("/").slice(0, -1)
      const crumbs = stems.flatMap((_, index) => {
        const parent = routes.get(stems.slice(0, index + 1).join("/") + "/")
        return parent && parent !== document ? [parent] : []
      })
      metadata.jsonLd = [
        {
          "@context": "https://schema.org",
          "@type": type === "article" ? "TechArticle" : "WebSite",
          url: canonical,
          name: document.title,
          ...(description && { description }),
          ...(locale && { inLanguage: locale }),
          ...(type === "article" &&
            rootDocument &&
            site.root && {
              isPartOf: { "@type": "WebSite", name: site.name, url: routeUrl(site.root, "/") },
            }),
        },
        ...(crumbs.length && site.root
          ? [
              {
                "@context": "https://schema.org",
                "@type": "BreadcrumbList",
                itemListElement: [...crumbs, document].map((page, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  name: page.title,
                  item: page === document ? canonical : routeUrl(site.root!, page.route),
                })),
              },
            ]
          : []),
        ...(structured ?? []),
      ]
    }
  }
  const indexable = documents.filter((doc) => {
    const metadata = raw.get(doc.key)!.metadata
    return (
      metadata.robots.index && site.root && metadata.canonical === routeUrl(site.root, doc.route)
    )
  })
  const indexableRoutes = new Set(indexable.map((document) => document.route))
  const hreflangs = localeAlternates(documents, localeKey, defaultLocale)
  for (const doc of indexable) {
    const record = raw.get(doc.key)!
    const choices =
      hreflangs
        .get(doc.key)
        ?.filter(({ locale, route }) => indexableRoutes.has(route) && validLocale(locale)) ?? []
    if (!site.root || choices.length < 2) continue
    const alternates = choices.map(({ locale, route }) => ({
      language: locale,
      url: routeUrl(site.root!, route),
    }))
    const preferred = alternates.find(({ language }) => language === defaultLocale)
    record.metadata.alternates = preferred
      ? [...alternates, { language: "x-default", url: preferred.url }]
      : alternates
    if (record.metadata.openGraph)
      record.metadata.openGraph.alternateLocales = choices
        .filter(({ locale }) => locale !== localeFor(doc))
        .map(({ locale }) => locale.replaceAll("-", "_"))
  }
  const global = mergedLayers(
    layers.filter((layer) => !layer.scope && !layer.document && !layer.context),
  )
  return {
    byDocument: raw,
    indexable,
    robots: {
      allow: global.fields.get("robots.allow")?.value as readonly string[] | undefined,
      disallow: global.fields.get("robots.disallow")?.value as readonly string[] | undefined,
    },
  }
}

function documentExcerpt(document: Document) {
  for (const section of document.sections)
    for (const { html } of section.artifacts) {
      const paragraph = /<p(?:\s[^>]*?)?>([\s\S]*?)<\/p>/i.exec(html)?.[1]
      if (!paragraph) continue
      const text = paragraph
        .replace(/<[^>]+>/g, "")
        .replace(
          /&(?:amp|lt|gt|quot|#39|nbsp);/g,
          (entity) =>
            ({
              "&amp;": "&",
              "&lt;": "<",
              "&gt;": ">",
              "&quot;": '"',
              "&#39;": "'",
              "&nbsp;": " ",
            })[entity] ?? entity,
        )
        .replace(/\s+/g, " ")
        .trim()
      if (text) {
        const characters = [...text]
        return characters.length > 165 ? characters.slice(0, 164).join("").trimEnd() + "…" : text
      }
    }
}
