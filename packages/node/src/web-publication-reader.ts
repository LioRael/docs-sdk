import { projectReadingChoices } from "@docs-sdk-dev/reader"
import type { ThemeLabelOverrides } from "@docs-sdk-dev/web/internal/theme-labels"
import { localeDimension } from "@docs-sdk-dev/reader"
import type { ResolvedMetadata } from "@docs-sdk-dev/core/metadata"
import type { OgImagesManifest } from "./og-images.js"
import { readFile } from "node:fs/promises"
import {
  buildSemanticIndex,
  createManifest,
  dimensionContext,
  scopedContext,
  DocsError,
  indexSearchRecords,
  requestAccessView,
  searchRecords,
  type AccessView,
  type AccessViewPlan,
  type Document,
  type SemanticIndex,
} from "@docs-sdk-dev/core"
import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import type { Manifest } from "@docs-sdk-dev/reader"
import { digest } from "./digest.js"
import { publishDimensionPlacements, publishDimensions } from "./published-dimensions.js"
import { attachExampleVerifications } from "./example-verifications.js"
import { mountMarkdown } from "./site-mount.js"

export interface WebResourceAsset {
  sha256: string
  base64: string
}

const resourceTypes = new Map([
  ["js", "text/javascript"],
  ["mjs", "text/javascript"],
  ["css", "text/css"],
  ["txt", "text/plain"],
  ["json", "application/json"],
  ["xml", "application/xml; charset=utf-8"],
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["avif", "image/avif"],
  ["mp3", "audio/mpeg"],
  ["ogg", "audio/ogg"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
  ["pdf", "application/pdf"],
  ["csv", "text/csv"],
  ["zip", "application/zip"],
  ["woff", "font/woff"],
  ["woff2", "font/woff2"],
  ["wasm", "application/wasm"],
])

export function resourceAssetHeaders(path: string) {
  return {
    "x-content-type-options": "nosniff",
    "content-type": resourceTypes.get(path.split(".").at(-1) ?? "") ?? "application/octet-stream",
  }
}

export function publicResourceAssetResponse(
  path: string,
  asset: WebResourceAsset,
  request?: Request,
) {
  const etag = '"' + asset.sha256 + '"'
  const validators = request?.headers
    .get("if-none-match")
    ?.split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
  const headers = {
    ...resourceAssetHeaders(path),
    etag,
    "cache-control": "public, max-age=0, must-revalidate",
  }
  if (validators?.includes(etag) || validators?.includes("*"))
    return new Response(null, { status: 304, headers })
  return new Response(request?.method === "HEAD" ? null : Buffer.from(asset.base64, "base64"), {
    headers,
  })
}

export interface WebPublication {
  manifest: Manifest
  themeLabels?: ThemeLabelOverrides
  accessRequired?: true
  readonly documents: Document[]
  readonly search: ReturnType<typeof indexSearchRecords>
  readonly semantic: SemanticIndex
  contexts?: Record<string, PublishedContext>
  metadata?: Record<string, ResolvedMetadata>
  og?: OgImagesManifest
  resources?: Record<string, WebResourceAsset>
}

export interface PrivateWebPublication {
  format: 1
  buildRevision: string
  access: AccessViewPlan
  documents: Document[]
  resources: Record<string, WebResourceAsset>
  presentation: AccessPresentation
  nativeInputs?: Record<string, string>
}

export type AccessPresentation = {
  themeLabels?: ThemeLabelOverrides
  searchCode?: "include" | "exclude"
  outline?: Manifest["outlineView"]
  outlineViews?: Manifest["outlineViews"]
  context?: PublishedContext
  dimensions?: readonly string[]
  basePath?: string
  persistenceId?: string
  derivedDimensionSources?: import("./load-config.js").ProjectDefinition["derivedDimensionSources"]
}

export function publicationContexts(
  documents: Document[],
  manifest: Manifest,
  definition: Parameters<typeof publishDimensions>[1],
  context?: PublishedContext,
) {
  const dimensions = publishDimensions(manifest, definition)
  const contexts = Object.create(null) as Record<string, PublishedContext>
  for (const document of documents) {
    const axes = dimensions?.definitions(document.identity) ?? []
    const contract = scopedContext(
      dimensionContext(
        axes,
        context,
        dimensions && {
          policy: dimensions.policyFor(document.identity),
          identity: document.identity,
          placement: manifest.dimensionPlacements?.[document.route],
        },
      ),
      document.contextScope,
      document.provenance[0]?.source,
    )
    const registered = new Set(contract?.keys.map((key) => key.id))
    const preferences = { ...projectReadingChoices(manifest.dimensionDeclarations) }
    if (
      !registered.has("packageManager") &&
      !preferences.packageManager &&
      document.sections.some((section) =>
        section.artifacts.some((artifact) => artifact.html.includes("data-docs-package-install")),
      )
    )
      preferences.packageManager = { default: "npm", values: ["npm", "pnpm", "yarn", "bun"] }
    const implicit = Object.entries(preferences).filter(([id]) => !registered.has(id))
    if (implicit.length) {
      const additions = implicit.map(([id, choice]) => ({
        id,
        default: choice.default ?? choice.values[0]!,
        values: choice.values,
        url: true,
      }))
      const names = additions.map((key) => key.id)
      const tabs = contract?.grants.Tabs
      contexts[document.key] = {
        ...contract,
        keys: [...(contract?.keys ?? []), ...additions],
        dimensionBindings: contract?.dimensionBindings,
        grants: {
          ...contract?.grants,
          Tabs: {
            ...tabs,
            read: [...(tabs?.read ?? []), ...names],
            write: [...(tabs?.write ?? []), ...names],
          },
        },
      }
    } else if (contract) contexts[document.key] = contract
  }
  return contexts
}

/** Run the existing Web projections over the authorized view before giving a request its Reader. */
export function createWebPublicationView(
  view: AccessView,
  revision: string,
  presentation: AccessPresentation = {},
  resources: Record<string, WebResourceAsset> = {},
): WebPublication {
  const { documents, entities, relations, redirects } = view
  const manifest = createManifest(
    documents,
    revision,
    presentation.basePath ? (text) => mountMarkdown(text, presentation.basePath!) : undefined,
  )
  if (view.navigationViews?.length) manifest.navigationViews = view.navigationViews
  publishDimensionPlacements(manifest, presentation.derivedDimensionSources)
  const contexts = publicationContexts(
    documents,
    manifest,
    {
      ...presentation,
      dimensionDeclarations: view.dimensionDeclarations,
      editions: view.editions,
    },
    presentation.context,
  )
  if (view.navigationTitles) manifest.navigationTitles = view.navigationTitles
  if (redirects.length) manifest.redirects = redirects
  if (presentation.outline) manifest.outlineView = presentation.outline
  if (presentation.outlineViews) manifest.outlineViews = presentation.outlineViews
  if (presentation.basePath) manifest.basePath = presentation.basePath
  if (presentation.persistenceId) manifest.persistenceId = presentation.persistenceId
  let search: WebPublication["search"] | undefined
  let graph: SemanticIndex | undefined
  let compiled: Document[] | undefined
  function semantic() {
    if (!graph) {
      const registry = view.relationTypes && {
        entities: new Map(),
        relations: new Map(view.relationTypes.map((type) => [type.name, type])),
      }
      const { index } = buildSemanticIndex(documents, { digest, entities, relations, registry })
      const ids = new Set(index.entities.map((item) => item.id))
      graph = {
        ...index,
        relations: index.relations.filter((edge) => ids.has(edge.source) && ids.has(edge.target)),
      }
    }
    return graph
  }
  return {
    manifest,
    get documents() {
      // Only documents displaying examples need verification facts. Ordinary reads can leave the graph lazy.
      return (compiled ??= documents.some((document) =>
        document.sections.some((section) =>
          section.artifacts.some(
            (artifact) => artifact.example || artifact.embeddedExamples?.length,
          ),
        ),
      )
        ? attachExampleVerifications(documents, semantic())
        : documents)
    },
    get search() {
      return (search ??= indexSearchRecords(
        searchRecords(documents, presentation.searchCode),
        localeDimension(view.editions),
      ))
    },
    get semantic() {
      return semantic()
    },
    ...(presentation.themeLabels && { themeLabels: presentation.themeLabels }),
    ...(Object.keys(contexts).length && { contexts }),
    ...(Object.keys(resources).length && { resources }),
  }
}

/** Open a revision-bound server file and build a fresh view with the host's current session. */
export async function openWebPublicationView(
  file: string,
  access: AccessDefinition,
  request: Request,
  expectedRevision: string,
): Promise<WebPublication> {
  const value = JSON.parse(await readFile(file, "utf8")) as PrivateWebPublication
  if (
    value.format !== 1 ||
    value.buildRevision !== expectedRevision ||
    !value.access ||
    !Array.isArray(value.documents)
  )
    throw new DocsError(
      "DOCS_ACCESS_DELIVERY",
      "The private server publication does not match the public build revision.",
    )
  const view = await requestAccessView(value.access, value.documents, access, request)
  const resources = Object.fromEntries(
    Object.entries(value.resources)
      .filter(([path]) => view.allowsAsset(path))
      .map(([path, asset]) => [path.slice(1), asset]),
  )
  return createWebPublicationView(
    view,
    expectedRevision,
    { ...value.presentation, derivedDimensionSources: value.access.derivedDimensionSources },
    resources,
  )
}

export function applyPrivatePublicationHeaders(result: Headers) {
  result.set("cache-control", "private, no-store")
  const vary = new Set(
    result
      .get("vary")
      ?.toLowerCase()
      .split(/\s*,\s*/),
  )
  if (!vary.has("*")) {
    vary.add("authorization")
    vary.add("cookie")
    result.set("vary", [...vary].join(", "))
  }
  result.delete("etag")
  result.delete("last-modified")
}
