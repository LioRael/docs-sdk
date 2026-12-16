import { localeDimension } from "@docs-sdk-dev/reader"
import { posix } from "node:path"
import {
  resolveMetadata,
  type MetadataDiagnostic,
  type ResolvedMetadata,
} from "@docs-sdk-dev/core/metadata"
import { sitemapXml } from "@docs-sdk-dev/core/sitemap"
import { localizedText, scopeLabel, type LocalizedText } from "@docs-sdk-dev/reader"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import { digest } from "./digest.js"
import {
  metadataAssetFilter,
  metadataImageLayers,
  metadataSourceAsset,
  readMetadataAsset,
} from "./metadata-inputs.js"
import type { AccessView, AccessViewPlan } from "@docs-sdk-dev/core"
import { pageTitles, type Snapshot } from "./project.js"
import type { ProjectDefinition } from "./load-config.js"
import type { OgImageResult, OgImagesManifest } from "./og-images.js"

export type OgCacheObservation =
  Extract<OgImageResult, { bytes: Uint8Array }>["cache"] | "deferred" | "fallback" | "failed"

export interface PublishedMetadata {
  metadata: ResolvedMetadata
  layers?: readonly string[]
  sources?: Record<string, string>
  diagnostics?: readonly MetadataDiagnostic[]
  image?: { path: string; mode: "static" | "dynamic"; template: string; renderer: string }
  imageFallback?: string
}

export interface MetadataPublication {
  pages: Record<string, PublishedMetadata>
  files: Map<string, Uint8Array>
  deferred?: OgImagesManifest
}

const socialFiles = "resource-assets/metadata/"
const media = new Set([".png", ".jpeg", ".jpg", ".webp", ".avif", ".gif"])
const plainRoot = (value: string) => value.startsWith("/") && !value.startsWith("//")
const encoded = (path: string) => path.split("/").map(encodeURIComponent).join("/")
const encoder = new TextEncoder()

function robotsRules(
  rules: { allow?: readonly string[]; disallow?: readonly string[] },
  mountedAt: string,
  privateRoutes: readonly string[] = [],
) {
  const normalize = (path: string) => path.replace(/[/$]+$/, "")
  const hidden = new Set(privateRoutes.map(normalize))
  return (
    [
      ["Allow", rules.allow],
      ["Disallow", rules.disallow],
    ] as const
  ).flatMap(([field, values]) =>
    (values ?? []).flatMap((path) => {
      if (!plainRoot(path) || /[\r\n\x00-\x1f]/.test(path))
        throw new DocsError(
          "DOCS_METADATA_ROBOTS",
          "Robots rules must use a single site-relative path.",
        )
      return hidden.has(normalize(path)) ? [] : [field + ": " + mountedAt + path]
    }),
  )
}

export async function prepareMetadata({
  documents,
  previewRoute,
  site,
  definition,
  snapshot,
  root,
  access,
  runtime = false,
  includeReferencedPublicFiles = false,
  checkOnly = false,
  onOgCache,
}: {
  documents: readonly Document[]
  /** Keep alternate editions and breadcrumb parents in scope, but prepare only this page’s image. */
  previewRoute?: string
  site: { name: string; root?: string; image?: string }
  definition?: ProjectDefinition
  snapshot?: Snapshot
  root?: string
  access?: { plan: AccessViewPlan; view: AccessView }
  runtime?: boolean
  includeReferencedPublicFiles?: boolean
  checkOnly?: boolean
  onOgCache?(document: string, observation: OgCacheObservation): void
}): Promise<MetadataPublication> {
  const allows = metadataAssetFilter(access?.plan, access?.view, snapshot)
  const files = new Map<string, Uint8Array>()
  const siteUrl = (path: string) => (site.root ?? "") + path
  function localImage(value: string, source: string) {
    const path = metadataSourceAsset(value, source)
    if (!path || !allows(path)) return
    if (path.startsWith("public/")) {
      const bytes = snapshot?.publicAssets.get(path)
      if (snapshot && !bytes) return
      if (includeReferencedPublicFiles && bytes) files.set(path.slice(7), bytes)
      return siteUrl("/" + encoded(path.slice(7)))
    }
    const extension = posix.extname(path).toLowerCase()
    const asset = media.has(extension) ? readMetadataAsset(snapshot, path) : undefined
    if (!asset?.bytes || asset.bytes.byteLength > 8 * 1024 * 1024) return
    const output = socialFiles + "images/" + asset.revision + extension
    files.set(output, asset.bytes)
    return siteUrl("/" + output)
  }
  function imageUrl(value: string, source: string) {
    if (/^https?:\/\//i.test(value)) {
      const url = URL.parse(value)
      if (!url || url.username || url.password) return
      if (!site.root || url.origin !== new URL(site.root).origin) return url.href
      const mount = new URL(site.root).pathname.replace(/\/$/, "")
      if (mount && !url.pathname.startsWith(mount + "/")) return
      const path = url.pathname.slice(mount.length)
      if (access && !access.view.allowsAsset(path)) return
      if (path.startsWith("/protected-assets/")) return
      if (definition?.sourceAssets?.has(path.slice(1))) return url.href
      return localImage(path, source)
    }
    return localImage(value, source)
  }
  const localeKey = localeDimension(definition?.editions)
  const result = resolveMetadata({
    site,
    documents,
    layers: [
      ...(definition?.metadataLayers ?? []),
      ...metadataImageLayers(snapshot, documents, allows),
    ],
    defaultLocale: definition?.editions?.defaultLocale,
    localeDimension: localeKey,
    imageUrl,
  })
  const pages = Object.create(null) as MetadataPublication["pages"]
  const lazy = [...result.byDocument.values()].some(({ image }) => image)
    ? await import("./og-images.js")
    : undefined
  const og =
    !checkOnly &&
    lazy?.createOgImages({
      root,
      cache: (root && lazy.createOgFileCache(root)) || undefined,
      templates: definition?.ogTemplates,
      renderers: definition?.ogRenderers,
    })
  const categories: Record<string, LocalizedText> = og
    ? { ...(snapshot && pageTitles(snapshot)), ...definition?.site?.navigation?.titles }
    : {}
  const dynamic = new Set<string>()
  for (const document of documents) {
    const { metadata, diagnostics, sources, layers, image } = result.byDocument.get(document.key)!
    const page: PublishedMetadata = {
      metadata,
      ...(access && !checkOnly ? {} : { layers, sources, diagnostics }),
    }
    pages[document.key] = page
    if (previewRoute && document.route !== previewRoute) continue
    if (!lazy || !image || !metadata.openGraph) continue
    if (image.generated.fallback) page.imageFallback = image.generated.fallback.url
    try {
      const generator = image.generated.generate
      const renderer = image.generated.renderer ?? lazy.defaultOgRenderer
      if (
        generator !== lazy.defaultOgTemplate &&
        !definition?.ogTemplates?.some(({ id }) => id === generator)
      )
        throw new DocsError("DOCS_OG_TEMPLATE", "Unknown Open Graph template: " + generator + ".")
      if (
        renderer !== lazy.defaultOgRenderer &&
        !definition?.ogRenderers?.some(({ id }) => id === renderer)
      )
        throw new DocsError("DOCS_OG_RENDERER", "Unknown Open Graph renderer: " + renderer + ".")
      const mode = image.generated.mode ?? "auto"
      const runtimeAvailable =
        runtime && generator === lazy.defaultOgTemplate && renderer === lazy.defaultOgRenderer
      // Automatic cards with a resolved shared image do not need a renderer on a static host.
      // Explicit static/dynamic requests retain their existing build fallback.
      if (mode === "auto" && !runtimeAvailable && page.imageFallback) {
        onOgCache?.(document.key, "fallback")
        continue
      }
      const props = image.generated.props ?? {}
      const assets = lazy.ogAssetPaths(props).map((value) => {
        const path = metadataSourceAsset(value, image.source)
        const asset = path && allows(path) && readMetadataAsset(snapshot, path)
        if (!asset)
          throw new DocsError(
            "DOCS_OG_ASSET_MISSING",
            "A configured font or logo is unavailable to this publication.",
          )
        return { path: value, bytes: asset.bytes }
      })
      if (!og) continue
      const category = categories[document.identity.scope]
      const entry = await og.register(
        image.generated,
        {
          title: metadata.openGraph.title,
          description: metadata.openGraph.description,
          category: category
            ? localizedText(
                category,
                document.identity.dimensions[localeKey],
                definition?.editions?.defaultLocale,
              )
            : scopeLabel(document.identity.scope),
          siteName: metadata.openGraph.siteName ?? site.name,
          context: document.identity.dimensions,
          ...(localeKey !== "locale" && { locale: document.identity.dimensions[localeKey] }),
        },
        assets,
      )
      const deferred = runtime && mode !== "static" && entry.supportsRuntime
      if (deferred) {
        dynamic.add(entry.path)
        onOgCache?.(document.key, "deferred")
      } else {
        const output = await og.render(entry.path)
        if (!output || !("bytes" in output)) throw new Error(output?.error ?? "No image output.")
        files.set(entry.path, output.bytes)
        onOgCache?.(document.key, output.cache)
      }
      const rendered = { ...entry.image, alt: image.generated.alt, url: siteUrl(entry.image.url) }
      metadata.openGraph.image = rendered
      if (metadata.twitter && image.twitterInherits) {
        metadata.twitter.image = rendered
        if (!sources["twitter.card"]) metadata.twitter.card = "summary_large_image"
      }
      page.image = {
        path: entry.path,
        mode: deferred ? "dynamic" : "static",
        template: entry.job.template,
        renderer: entry.job.renderer,
      }
    } catch (error) {
      if (!checkOnly && image.generated.failure === "error") throw error
      onOgCache?.(document.key, page.imageFallback ? "fallback" : "failed")
      diagnostics.push({
        code: error instanceof DocsError ? error.code : "DOCS_OG_GENERATION",
        message: access ? "The Open Graph image could not be generated." : String(error),
        ...(access ? {} : { source: image.source }),
      })
      if (access && !checkOnly)
        page.diagnostics = [
          { code: "DOCS_OG_GENERATION", message: "The Open Graph image could not be generated." },
        ]
    }
  }
  const mountedAt = site.root ? new URL(site.root).pathname.replace(/\/$/, "") : ""
  const directives = robotsRules(result.robots, mountedAt, access?.plan.dynamicRoutes)
  if (checkOnly) return { pages, files }
  if (site.root) {
    const links = result.indexable.map(({ key }) => ({
      url: pages[key]!.metadata.canonical!,
      alternates: pages[key]!.metadata.alternates.map(({ language, url }) => ({
        locale: language,
        url,
      })),
    }))
    const fileLimit = 25_000
    if (links.length <= fileLimit) files.set("sitemap.xml", encoder.encode(sitemapXml(links)))
    else {
      const urls: string[] = []
      for (let offset = 0; offset < links.length; offset += fileLimit) {
        const file = "sitemap-" + (urls.length + 1) + ".xml"
        files.set(file, encoder.encode(sitemapXml(links.slice(offset, offset + fileLimit))))
        urls.push(siteUrl("/" + file))
      }
      files.set(
        "sitemap.xml",
        encoder.encode(
          '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
            urls
              .map((url) => "<sitemap><loc>" + url.replaceAll("&", "&amp;") + "</loc></sitemap>")
              .join("") +
            "</sitemapindex>\n",
        ),
      )
    }
  }
  const customRobots =
    allows("public/robots.txt") && snapshot?.publicAssets.get("public/robots.txt")
  if (!customRobots) {
    const content = ["User-agent: *", ...directives]
    if (site.root) content.push("Sitemap: " + siteUrl("/sitemap.xml"))
    files.set("robots.txt", encoder.encode(content.join("\n") + "\n"))
  }
  return { pages, files, ...(dynamic.size && og && { deferred: og.manifest(dynamic) }) }
}

export function webMetadataResources(files: ReadonlyMap<string, Uint8Array>) {
  return Object.fromEntries(
    [...files].map(([path, bytes]) => [
      path,
      {
        sha256: digest(bytes),
        base64: Buffer.from(bytes).toString("base64"),
      },
    ]),
  )
}
