import {
  planProjectPublication,
  preparePublicPublicationView,
  siteBasePath,
} from "./publication-plan.js"
import { isAgentApiPath } from "./agent-delivery.js"
import { prepareAgentPublication } from "./agent-publication.js"
import { digestCanonicalArray } from "./digest.js"
import { analyzeProjectSemantics } from "./project-analysis.js"
import { nonPublicMetadata } from "@docs-sdk-dev/core/metadata"
import { prepareMetadata, type MetadataPublication } from "./metadata-publication.js"
import type { SiteSsrInput, WebBuild, WithWeb } from "./web-adapter.js"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { publicationTargets, type PublicationConfig } from "./publication-targets.js"
import { publishDimensionPlacements, publishDimensions } from "./published-dimensions.js"
import { visitProductDocuments } from "@docs-sdk-dev/web/navigation"
import { sitemapXml } from "@docs-sdk-dev/core/sitemap"
import { webEnvironmentInput } from "./snapshot-inputs.js"
import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join, posix, relative, resolve, sep } from "node:path"
import { createHeadingMarkdownWriter, writeDocumentMarkdown } from "./section-markdown.js"
import {
  compileNavigationViews,
  dimensionContext,
  scopedContext,
  isSourceAssetPath,
  indexSearchRecords,
  buildSemanticIndex,
  searchRecords,
  localeAlternates,
  buildSourceIndex,
  canonicalJson,
  checkContracts,
  createManifest,
  encodeSemanticShards,
  brokenLinks,
  duplicateAnchors,
  type BrokenLink,
  type SemanticIndex,
  type EntityInput,
  type RelationContribution,
  type Contract,
  type ContractConfig,
  DocsError,
  documentMarkdown,
  hostRedirects,
  llmsFullText,
  llmsText,
  redirectHtml,
  sectionMarkdown,
  type Document,
  type ExampleVerificationSummary,
  type Redirect,
  localized,
  editionPolicy,
  type EditionPolicy,
  type UrlPolicy,
} from "@docs-sdk-dev/core"
import {
  conditionReferences,
  createDimensionInspector,
  createPublicationProjectionCatalog,
  defineOutline,
  documentKey,
  isPublicationPath,
  localeDimension,
  createSemanticReader,
  localizedTitles,
  type LocalizedText,
} from "@docs-sdk-dev/reader"
import {
  activePublicationRecord,
  activatePublication,
  verifyLocalPublication,
  withPublicationLock,
  type PublicationRecord,
} from "./publications.js"
import { exampleVerificationReader } from "./example-verifications.js"
import { inventoryPath, sealArtifacts } from "./artifacts.js"
import { assetReaders } from "./asset-impact.js"
import {
  planPublicationAccess,
  projectNavigationViews,
  publicationAssetBytes,
  type PublicationAccessPlan,
  type PublicationAccessView,
} from "./access-publication.js"
import type { ProjectDefinition } from "./load-config.js"
import { validatePublishedDimensionValues } from "./dimension-values.js"
import {
  capture,
  digest,
  generatedDirectories,
  pageTitles,
  presentationRevision,
  projectDimensions,
  projectRedirects,
  snapshotSourceMap,
  toolchainState,
  type Snapshot,
} from "./project.js"

import { captureThemePackage, themePackagePrefix } from "./theme-packages.js"

const serverStage = (output: string) => join(dirname(output), "site-server")

export const sourceRoles = {
  "package.json": "toolchain",
  "bun.lock": "toolchain",
  "bun.lockb": "toolchain",
  "package-lock.json": "toolchain",
  "pnpm-lock.yaml": "toolchain",
  "yarn.lock": "toolchain",
  "docs.config.ts": "project",
  "docs.inputs.json": "project",
  "site/style.css": "projection",
  "site/theme.tsx": "projection",
} as const

/** Validate site.url and return it without a trailing slash, ready to prefix routes. */
export function siteRoot(url: string) {
  let base: URL
  try {
    base = new URL(url)
  } catch {
    throw new DocsError(
      "DOCS_SITE_INVALID",
      `site.url ${JSON.stringify(url)} is not an absolute URL.`,
      { field: "site.url" },
    )
  }
  if (
    (base.protocol !== "https:" && base.protocol !== "http:") ||
    base.search ||
    base.hash ||
    base.username ||
    base.password
  )
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "site.url must be an http or https URL without credentials, a query, or a fragment.",
      { field: "site.url" },
    )
  if (
    !/^\/(?:[a-z0-9._~%/-]*)$/i.test(base.pathname) ||
    base.pathname.includes("//") ||
    /%(?:2f|5c)|%(?![0-9a-f]{2})/i.test(base.pathname)
  )
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "Use URL path segments with percent-encoded special characters in site.url.",
      { field: "site.url" },
    )
  return base.href.replace(/\/$/, "")
}

export { siteBasePath } from "./publication-plan.js"

/**
 * Absolute page URLs for search engines, with `hreflang` alternates between the locale editions of a page.
 * Deterministic: no timestamps, so unchanged inputs give identical bytes.
 */
export function sitemap(
  url: string,
  documents: readonly Document[],
  localeKey = "locale",
  defaultLocale?: string,
) {
  const root = siteRoot(url)
  const alternates = localeAlternates(documents, localeKey, defaultLocale)
  const seen = new Set<string>()
  return sitemapXml(
    documents
      .filter((document) => !seen.has(document.route) && seen.add(document.route))
      .map((document) => ({
        url: root + document.route,
        alternates: alternates
          .get(document.key)
          ?.map((link) => ({ locale: link.locale, url: root + link.route })),
      })),
  )
}

/** What is wrong with a broken link, as builds and editors report it with DOCS_LINK_BROKEN. */
export function brokenLinkMessage(link: Pick<BrokenLink, "url" | "reason">) {
  return link.reason === "fragment"
    ? `${link.url} names a section or heading that page does not have.`
    : link.reason === "file"
      ? link.url.startsWith("/content/")
        ? `${link.url} is not a published Markdown file.`
        : `${link.url} is not a file in public/, a provider asset or an emitted Web asset at every published placement.`
      : `${link.url} is not a page or redirect of this site. Link to the page's current route, or add a redirect for the old URL.`
}

/**
 * Checks that depend on the whole site rather than one document: redirects against the published routes, and every
 * site-absolute link against the pages, redirects and Markdown the build publishes. Returns the normalized redirects.
 */
export function checkSite(
  documents: readonly Document[],
  declared: readonly Redirect[] = [],
  files?: readonly string[],
  options: Pick<OutputOptions, "editions" | "dimensions" | "urls"> & {
    generatedAssets?: ReadonlySet<string>
  } = {},
) {
  const redirects = projectRedirects(
    documents,
    declared,
    options.editions,
    options.dimensions,
    options.urls,
  )
  if (files) checkPublic(files, documents, redirects)
  const [duplicate] = duplicateAnchors(documents)
  if (duplicate)
    throw new DocsError(
      "DOCS_ANCHOR_DUPLICATE",
      `The anchor #${duplicate.anchor} appears twice on one page, so links to it ` +
        "are ambiguous. Rename the heading.",
      { source: duplicate.source, document: duplicate.document },
    )
  const broken = brokenLinks(
    documents,
    redirects,
    files && new Set(files.map((file) => file.slice("public".length))),
    options.generatedAssets,
  )
  if (broken.length) {
    const [first] = broken
    const more =
      broken.length > 1
        ? ` ${broken.length - 1} more link${broken.length > 2 ? "s are" : " is"} broken.`
        : ""
    throw new DocsError("DOCS_LINK_BROKEN", brokenLinkMessage(first!) + more, {
      source: first!.source,
      line: first!.line,
      document: first!.document,
    })
  }
  return redirects
}

/** Top-level outputs the build writes; a public file may not replace them or sit inside a generated directory. */
const generated = new Set([
  inventoryPath,
  "index.html",
  "404.html",
  "manifest.json",
  "search.json",
  "sitemap.xml",
  "metadata.json",
  "contracts.json",
  "dependencies.json",
  "llms.txt",
  "llms-full.txt",
  "_redirects",
])

/** Files under `public/` are copied to the site root; refuse any that would replace or mix with generated output. */
function checkPublic(
  files: readonly string[],
  documents: readonly Document[],
  redirects: readonly Redirect[],
) {
  const routes = documents.map((document) => document.route)
  // A directory shared with child pages owns its redirect index, not every sibling asset.
  const ancestors = new Set<string>()
  for (const route of routes)
    for (
      let slash = route.indexOf("/", 1);
      slash < route.length - 1 && slash !== -1;
      slash = route.indexOf("/", slash + 1)
    )
      ancestors.add(route.slice(0, slash + 1))
  const shared = redirects.filter(({ from }) => ancestors.has(from))
  const sharedRoutes = new Set(shared.map(({ from }) => from))
  const reservedFiles = [...generated, ...shared.map(({ from }) => from.slice(1) + "index.html")]
  const pages = [
    ...routes,
    ...redirects.filter(({ from }) => !sharedRoutes.has(from)).map(({ from }) => from),
  ].map((route) => route.slice(1))
  const directories = [...generatedDirectories, ...pages.filter(Boolean)]
  for (const file of files) {
    const path = file.slice("public/".length)
    // A file inside a generated directory, or named like one (public/guide while /guide/... pages exist), cannot coexist.
    const inside = directories.find(
      (directory) => path.startsWith(directory) || directory.startsWith(`${path}/`),
    )
    const conflict = reservedFiles.some((name) => path === name || path.startsWith(name + "/"))
      ? "a file the build writes"
      : inside
        ? generatedDirectories.includes(inside)
          ? "a directory the build writes"
          : `the page or redirect at /${inside}`
        : undefined
    if (conflict)
      throw new DocsError(
        "DOCS_PUBLIC_CONFLICT",
        `${file} would be published at /${path}, inside ${conflict}. Move or rename it.`,
        { source: file },
      )
  }
}

export function assetFiles(snapshot?: Snapshot, providers?: ReadonlyMap<string, Uint8Array>) {
  if (!snapshot && !providers?.size) return undefined
  const files = [...(snapshot?.publicAssets.keys() ?? [])]
  for (const path of providers?.keys() ?? []) {
    if (!isSourceAssetPath(path))
      throw new DocsError("DOCS_SOURCE_ASSET", "Expected a relative Source asset path.", {
        source: path,
      })
    files.push("public/" + path)
  }
  const paths = new Set(files)
  if (paths.size !== files.length)
    throw new DocsError("DOCS_PUBLIC_CONFLICT", "A provider and public/ publish the same asset.")
  for (const file of files) {
    for (let parent = posix.dirname(file); parent !== "."; parent = posix.dirname(parent)) {
      if (paths.has(parent))
        throw new DocsError("DOCS_PUBLIC_CONFLICT", `Asset ${parent} conflicts with ${file}.`, {
          source: parent,
        })
    }
  }
  return files
}

type SiteAuth = NonNullable<NonNullable<ProjectDefinition["site"]>["auth"]>
interface AccessDelivery {
  plan: PublicationAccessPlan
  view: PublicationAccessView
  definition: ProjectDefinition
  documents: Document[]
  files: readonly string[]
  auth?: SiteAuth
}

export interface OutputOptions {
  dev?: boolean
  ssr?: boolean
  requestOnly?: boolean
  projectDefinition?: ProjectDefinition
  outlineViews?: import("@docs-sdk-dev/reader").Manifest["outlineViews"]
  metadataRoot?: string
  metadata?: MetadataPublication
  onOgCache?: Parameters<typeof prepareMetadata>[0]["onOgCache"]
  accessDelivery?: AccessDelivery
  dimensionDeclarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  publication?: PublicationConfig
  registry?: ProjectDefinition["registry"]
  relations?: readonly RelationContribution[]
  sourceAssets?: ReadonlyMap<string, Uint8Array>
  publishedSources?: ProjectDefinition["publishedSources"]
  entities?: readonly EntityInput[]
  snapshot?: Snapshot
  contracts?: ContractConfig
  contractRules?: readonly Contract[]
  site?: import("./load-config.js").ProjectDefinition["site"]
  redirects?: readonly Redirect[]
  /** The project's dimension order, for edition switchers. */
  dimensions?: readonly string[]
  /** The project's edition policy: default editions answer at shorter URLs; switchers offer locales and fall back. */
  editions?: EditionPolicy
  /** How edition URLs read (pairs or values, omitted defaults); redirects and scope roots follow it. */
  urls?: UrlPolicy
}

function siteAuth(
  auth: ProjectDefinition["site"],
  documents: readonly Document[],
  redirects: readonly Redirect[],
  files: readonly string[] = [],
): SiteAuth | undefined {
  const settings = auth?.auth
  if (settings === undefined) return undefined
  const invalid = (message: string) =>
    new DocsError("DOCS_ACCESS_INVALID", message, { field: "site.auth" })
  if (
    !settings ||
    typeof settings !== "object" ||
    Array.isArray(settings) ||
    Object.keys(settings).some(
      (key) => !["login", "logout", "denied", "upgrade", "routes"].includes(key),
    ) ||
    (settings.routes !== undefined && !Array.isArray(settings.routes))
  )
    throw invalid("Configure site.auth with local login, logout, denied, upgrade or routes paths.")
  const targets = [settings.login, settings.logout, settings.denied, settings.upgrade]
    .filter((path) => path !== undefined)
    .concat(settings.routes ?? [])
  const used = new Set(
    [
      ...documents.map((document) => document.route),
      ...redirects.map((rule) => rule.from),
      ...files.map((file) => file.slice(6)),
    ].map((path) => path.replace(/\/$/, "")),
  )
  for (const path of targets) {
    if (
      typeof path !== "string" ||
      !/^\/(?:[a-zA-Z0-9_.~-]+\/)*[a-zA-Z0-9_.~-]+\/?$/.test(path) ||
      /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)
    )
      throw invalid("Auth endpoints require a same-origin path, such as /auth/callback.")
    const normalized = path.replace(/\/$/, "")
    if (
      used.has(normalized) ||
      normalized === "/api/docs" ||
      normalized.startsWith("/api/docs/") ||
      generated.has(normalized.slice(1)) ||
      generatedDirectories.some((prefix) => (normalized.slice(1) + "/").startsWith(prefix))
    )
      throw invalid(`Auth endpoint ${path} conflicts with documentation output.`)
  }
  return settings
}

/** Validate site.editUrl: an http(s) URL pattern with a {path} placeholder for the page's project path. */
export function siteEditUrl(site?: { editUrl?: unknown }) {
  const pattern = site?.editUrl
  if (pattern === undefined) return undefined
  let valid = typeof pattern === "string" && pattern.includes("{path}")
  if (valid)
    try {
      valid = /^https?:$/.test(new URL((pattern as string).replaceAll("{path}", "x")).protocol)
    } catch {
      valid = false
    }
  if (!valid)
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "site.editUrl must be an http or https URL containing {path}, " +
        "such as https://github.com/acme/docs/edit/main/{path}.",
      { field: "site.editUrl" },
    )
  return pattern as string
}

/**
 * The absolute URL of site.image for link previews. A site path must name a file in public/ (when the build knows
 * them) and becomes absolute with site.url; without one there is no absolute URL to give, so previews get none.
 */
export function siteImage(
  site: { image?: unknown } | undefined,
  root: string | undefined,
  publicFiles?: readonly string[],
) {
  const image = site?.image
  if (image === undefined) return undefined
  const fail = (message: string): never => {
    throw new DocsError("DOCS_SITE_INVALID", message, { field: "site.image" })
  }
  if (typeof image !== "string" || !image)
    return fail("site.image must be a site path such as /images/social.png or an http(s) URL.")
  if (image.startsWith("/") && !image.startsWith("//")) {
    if (publicFiles && !publicFiles.includes(`public${image}`))
      fail(`site.image ${image} is not a file in public/.`)
    return root ? root + image : undefined
  }
  let url: URL | undefined
  try {
    url = new URL(image)
  } catch {
    url = undefined
  }
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password)
    fail("site.image must be a site path such as /images/social.png or an http(s) URL.")
  return image
}

const navigationError =
  'site.navigation takes sidebar: "all", "section", "window" or "auto", and titles: an object from scope to its name, or to its name per locale.'
function siteNavigation(site?: { navigation?: unknown }) {
  const navigation = site?.navigation as { sidebar?: unknown; titles?: unknown } | undefined
  if (navigation === undefined) return {}
  const keys = navigation && typeof navigation === "object" ? Object.keys(navigation) : null
  if (
    !keys ||
    keys.some((key) => !["sidebar", "titles", "views", "viewSources", "folderViews"].includes(key))
  )
    throw new DocsError("DOCS_SITE_INVALID", navigationError, { field: "site.navigation" })
  return navigation
}

/** How much navigation each page lists, from site.navigation.sidebar. The default is "all". */
export function siteSidebar(site?: {
  navigation?: unknown
}): "all" | "section" | "window" | "auto" {
  const { sidebar } = siteNavigation(site)
  if (
    sidebar !== undefined &&
    sidebar !== "all" &&
    sidebar !== "section" &&
    sidebar !== "window" &&
    sidebar !== "auto"
  )
    throw new DocsError("DOCS_SITE_INVALID", navigationError, { field: "site.navigation.sidebar" })
  return (sidebar as "all" | "section" | "window" | "auto" | undefined) ?? "all"
}

/**
 * Names for navigation sections and folders, from site.navigation.titles, by scope (`reference/api` for a nested
 * one). A scope without one is named from its last path segment.
 */
export function siteNavigationTitles(site?: {
  navigation?: unknown
}): Record<string, LocalizedText> | undefined {
  const { titles } = siteNavigation(site)
  if (titles === undefined) return undefined
  if (
    !titles ||
    typeof titles !== "object" ||
    Array.isArray(titles) ||
    Object.values(titles).some((title) => !localized(title))
  )
    throw new DocsError("DOCS_SITE_INVALID", navigationError, { field: "site.navigation.titles" })
  return Object.fromEntries(
    Object.entries(titles as Record<string, LocalizedText>).map(([scope, title]) => [
      scope,
      typeof title === "string"
        ? title.trim()
        : Object.fromEntries(Object.entries(title).map(([locale, text]) => [locale, text.trim()])),
    ]),
  )
}

/** The site's name, from site.title; projects that set none are called "Documentation". */
export function siteTitle(site?: { title?: unknown }) {
  if (site?.title === undefined) return "Documentation"
  if (typeof site.title !== "string" || !site.title.trim())
    throw new DocsError("DOCS_SITE_INVALID", "site.title must be non-empty text.", {
      field: "site.title",
    })
  return site.title.trim()
}

/**
 * Every site setting the CLI can check without a web adapter, resolved: the root for absolute URLs, the title, the
 * edit URL pattern and the preview image. `docs validate` and builds share it. Labels belong to the adapter, which
 * checks them when it renders.
 */
export function siteSettings(
  site: OutputOptions["site"],
  publicFiles?: readonly string[],
  hasStylesheet?: boolean,
) {
  if (site?.renderer !== undefined && site.renderer !== "solid" && site.renderer !== "react")
    throw new DocsError("DOCS_SITE_INVALID", "Expected solid or react for site.renderer.", {
      field: "site.renderer",
    })
  if (site?.agent !== undefined && typeof site.agent !== "boolean")
    throw new DocsError("DOCS_SITE_INVALID", "site.agent must be a boolean.", {
      field: "site.agent",
    })
  const theme = resolveTheme(site?.theme)
  if ((theme.cssMode === "replace" || theme.cssMode === "replace-skin") && hasStylesheet === false)
    throw new DocsError(
      "DOCS_SITE_INVALID",
      `site.theme.cssMode ${theme.cssMode} requires site/style.css.`,
      { field: "site.theme.cssMode" },
    )
  if (
    site?.searchCode !== undefined &&
    site.searchCode !== "include" &&
    site.searchCode !== "exclude"
  )
    throw new DocsError("DOCS_SITE_INVALID", "Expected include or exclude for site.searchCode.", {
      field: "site.searchCode",
    })
  const githubUrl = site?.githubUrl
  if (
    githubUrl !== undefined &&
    (typeof githubUrl !== "string" ||
      !/^https:\/\/github\.com\/[a-z\d-]+\/[a-z\d_.-]+\/?$/i.test(githubUrl) ||
      !/^\/[^/]+\/[^/]+\/?$/.test(new URL(githubUrl).pathname))
  )
    throw new DocsError(
      "DOCS_SITE_INVALID",
      "site.githubUrl must be an HTTPS GitHub repository URL.",
      {
        field: "site.githubUrl",
      },
    )
  const root = site?.url !== undefined ? siteRoot(site.url) : undefined
  const sidebar = siteSidebar(site)
  const scopedByDefault = siteNavigation(site).sidebar === undefined
  return {
    root,
    title: siteTitle(site),
    editUrl: siteEditUrl(site),
    githubUrl,
    image: siteImage(site, root, publicFiles),
    sidebar: scopedByDefault ? undefined : sidebar,
    titles: siteNavigationTitles(site),
  }
}

export function validateSemantics(
  documents: readonly Document[],
  options: Parameters<typeof analyzeProjectSemantics>[1] &
    Pick<OutputOptions, "contracts" | "contractRules" | "snapshot" | "accessDelivery">,
  build = buildSemanticIndex,
) {
  const { index, diagnostics, derivations } = analyzeProjectSemantics(documents, options, {
    snapshot: options.snapshot,
    // A restricted delivery cannot reconstruct denied dependencies.
    derivations: !options.accessDelivery,
    build,
  })
  if (diagnostics.length) {
    const [first] = diagnostics
    throw new DocsError(first!.code, first!.message, {
      source: first!.source,
      document: first!.entity,
    })
  }
  const report = checkContracts(index, createSemanticReader(index), {
    config: options.contracts,
    additionalContracts: options.contractRules,
    derivations: derivations?.rows,
  })
  const failed = report.findings.find(
    (finding) => finding.severity === "error" && finding.waived === undefined,
  )
  if (failed) {
    const [evidence] = failed.evidence
    throw new DocsError("DOCS_CONTRACT_FAILED", `${failed.contract}: ${failed.message}`, {
      document: failed.entity,
      source: evidence?.source,
      line: evidence?.range?.start,
    })
  }
  return { index, report }
}

export interface OutputBuilders {
  entities?: ReturnType<typeof import("@docs-sdk-dev/core").createSemanticIndexBuilder>
  manifest?: typeof createManifest
  search?: typeof searchRecords
  semantic?: (index: SemanticIndex) => ReturnType<typeof encodeSemanticShards>
}

export async function writeOutputs(
  output: string,
  documents: Document[],
  revision: string,
  web: WebBuild | undefined,
  {
    ssr,
    requestOnly,
    projectDefinition,
    snapshot,
    publication,
    registry,
    dimensionDeclarations,
    contracts,
    contractRules,
    entities,
    relations,
    publishedSources,
    sourceAssets,
    accessDelivery,
    outlineViews,
    metadata,
    site,
    redirects: declared = [],
    dimensions,
    editions,
    urls,
  }: OutputOptions = {},
  builders: OutputBuilders = {},
  semantics: {
    index: SemanticIndex
    report?: ReturnType<typeof checkContracts>
  } = validateSemantics(documents, {
    entities,
    relations,
    contracts,
    contractRules,
    registry,
    snapshot,
    dimensions,
    dimensionDeclarations,
    editions,
    accessDelivery,
  }),
  selected = publicationTargets(publication),
  previewRoute?: string,
) {
  if (ssr) documents = web?.prepareCode?.(documents) ?? documents
  const publicFiles = assetFiles(snapshot, sourceAssets)
  const policy = editionPolicy(editions)
  const assets = web
    ? await readdir(join(output, "assets"), { recursive: true, withFileTypes: true })
    : []
  const generatedAssets = new Set(
    assets
      .filter((entry) => entry.isFile())
      .map(
        (entry) => "/" + relative(output, join(entry.parentPath, entry.name)).split(sep).join("/"),
      ),
  )
  const redirects = accessDelivery
    ? accessDelivery.view.redirects
    : previewRoute
      ? projectRedirects(documents, declared, editions, dimensions, urls)
      : checkSite(documents, declared, publicFiles, { editions, dimensions, urls, generatedAssets })
  if (accessDelivery) {
    const { definition } = accessDelivery
    checkSite(accessDelivery.documents, definition.redirects, accessDelivery.files, {
      editions: definition.editions,
      dimensions: definition.dimensions,
      urls: definition.urls,
      generatedAssets,
    })
    if (publicFiles) checkPublic(publicFiles, documents, redirects)
  }
  const settings = siteSettings(site, publicFiles)
  const { root, title, editUrl, githubUrl, sidebar } = settings
  const prefix = siteBasePath(root)
  const mount = prefix ? await import("./site-mount.js") : undefined
  const markdown = (text: string) => (mount ? mount.mountMarkdown(text, prefix) : text)
  const manifest = (builders.manifest ?? createManifest)(documents, revision, markdown)
  if (site?.persistenceId) manifest.persistenceId = site.persistenceId
  const scoped = publishDimensions(manifest, {
    dimensionDeclarations,
    dimensions,
    editions,
  })
  if (site?.outline) manifest.outlineView = defineOutline(site.outline)
  if (outlineViews) manifest.outlineViews = outlineViews
  if (registry) manifest.extensions = registry.descriptor
  const localeKey = localeDimension(policy)
  const searchCode = site?.searchCode === "include" ? "include" : "exclude"
  manifest.projections = createPublicationProjectionCatalog(searchCode)
  manifest.projections.targets = manifest.projections.targets.filter((item) =>
    selected.targets.has(item.target),
  )
  if (publishedSources?.length) manifest.sources = publishedSources
  // The access plan already resolved titles from the full capture before public files were filtered.
  const folders = accessDelivery
    ? (accessDelivery.plan.navigationTitles ?? {})
    : snapshot
      ? pageTitles(snapshot)
      : {}
  const folderTitles = accessDelivery
    ? Object.fromEntries(
        Object.entries(folders).filter(([scope]) =>
          documents.some(
            ({ identity }) => identity.scope === scope || identity.scope.startsWith(scope + "/"),
          ),
        ),
      )
    : folders
  const titles =
    Object.keys(folderTitles).length || settings.titles
      ? { ...folderTitles, ...settings.titles }
      : undefined
  if (titles) manifest.navigationTitles = titles
  const navigationDefinitions = projectNavigationViews(site?.navigation, documents)
  if (accessDelivery) manifest.navigationViews = accessDelivery.view.navigationViews
  else if (
    navigationDefinitions ||
    registry?.ordered.some((extension) => extension.navigation?.transform)
  )
    manifest.navigationViews = compileNavigationViews(
      navigationDefinitions,
      documents,
      semantics.index,
      registry?.ordered,
      titles,
      policy.defaultLocale,
      localeKey,
      site?.navigation?.viewSources,
    )
  if (!accessDelivery && projectDefinition)
    validatePublishedDimensionValues(
      projectDefinition,
      { navigationViews: manifest.navigationViews },
      "docs.config.ts",
    )
  publishDimensionPlacements(manifest, projectDefinition?.derivedDimensionSources)
  if (prefix) manifest.basePath = prefix
  const labels = site?.labels
  // The adapter owns its interface text and reports label mistakes as plain errors; they are site configuration errors.
  // Pages carry the link preview image; the 404 page, like its missing canonical URL, does not.
  const serverPages: SiteSsrInput["pages"][number][] = []
  // Recorded example verification lives in example entities; a theme with ExampleStatus shows it after each example.
  const verificationsOf = exampleVerificationReader(semantics.index)
  const exampleVerifications = (document: Document) => {
    const found = Object.assign(
      {},
      ...document.sections.flatMap((section) =>
        section.artifacts.map((artifact) => verificationsOf(artifact)),
      ),
    ) as Record<string, ExampleVerificationSummary[]>
    return Object.keys(found).length ? found : undefined
  }
  const products = new Map<string, Set<string>>()
  visitProductDocuments(manifest.navigationViews ?? [], (product, key) => {
    const placements = products.get(key) ?? new Set<string>()
    placements.add(product)
    products.set(key, placements)
  })
  const visibilityGroups = (document: Document) =>
    products.get(document.key) ?? [document.identity.scope.split("/")[0]!]
  const visibilityAxes = new Map<string, Set<string>>()
  const documentAxes = new Map<Document, ReadonlySet<string>>()
  for (const document of documents) {
    if (!document.availability && !document.when) continue
    const keys = new Set(Object.keys(document.availability ?? {}))
    conditionReferences(
      document.when,
      (message) => {
        throw new DocsError("DOCS_PAGE_AVAILABILITY_INVALID", message, {
          source: document.provenance[0]?.source ?? document.route,
          field: "when",
        })
      },
      (name) => keys.add(name),
    )
    documentAxes.set(document, keys)
    for (const group of visibilityGroups(document)) {
      const axes = visibilityAxes.get(group) ?? new Set<string>()
      for (const key of keys) axes.add(key)
      visibilityAxes.set(group, axes)
    }
  }
  const navigationAxes = new Map<string, Set<string>>()
  for (const view of manifest.navigationViews ?? []) {
    const key = canonicalJson(view.context)
    const keys = navigationAxes.get(key) ?? new Set<string>()
    function collect(nodes: typeof view.nodes) {
      for (const node of nodes) {
        conditionReferences(
          node.when,
          (message) => {
            throw new DocsError("DOCS_NAVIGATION_INVALID", message, { field: view.name })
          },
          (name) => keys.add(name),
        )
        if (node.children) collect(node.children)
      }
    }
    collect(view.nodes)
    if (keys.size) navigationAxes.set(key, keys)
  }
  const contextPageDefaults: Record<string, Record<string, string>> = {}
  const contextualPages = new Map(
    documents.flatMap((document) => {
      const keys = new Set([
        ...Object.keys(document.contextDefaults ?? {}),
        ...(document.contextVariants ?? []).flatMap(({ context }) => Object.keys(context)),
        ...(documentAxes.get(document) ?? []),
        ...(navigationAxes.get(canonicalJson(document.identity.dimensions)) ?? []),
        ...[...visibilityGroups(document)].flatMap((group) => [
          ...(visibilityAxes.get(group) ?? []),
        ]),
      ])
      if (!keys.size || !scoped) return []
      const fixed = {
        ...manifest.dimensionPlacements?.[document.route],
        ...document.identity.dimensions,
        ...document.contextScope?.values,
      }
      const { current, variants } = scoped.projections(document.identity, keys, fixed)
      if (!variants.length) return []
      contextPageDefaults[document.route] = current
      return [
        [
          document.route,
          variants.map(({ context, requested }) => ({
            context,
            requested,
            file:
              "__docs-context/" +
              digest(canonicalJson([document.route, context])).slice(0, 24) +
              ".html",
          })),
        ] as const,
      ]
    }),
  )
  const pathsFor = (locales: string[]) =>
    Object.fromEntries(
      (locales.length ? [...locales, ...(scoped ? ["all"] : [])] : ["all"]).map((key) => [
        key,
        `/search/${key}/`,
      ]),
    )
  let searchPaths: Record<string, string>
  const render = async (
    web: WebBuild,
    document: Document,
    {
      root,
      preview = false,
      renderContext,
      contextPage,
      nativeHeadings = false,
    }: {
      root?: string
      preview?: boolean
      renderContext?: Record<string, string>
      contextPage?: string
      nativeHeadings?: boolean
    },
  ) => {
    try {
      const settings = {
        root,
        renderContext,
        contextPage,
        contextPages: contextualPages.get(document.route),
        contextPageDefault: contextPageDefaults[document.route],
        title,
        labels,
        persistenceId: site?.persistenceId,
        motion: site?.motion,
        editUrl,
        githubUrl,
        exampleVerifications: exampleVerifications(document),
        sidebar,
        titles,
        auth: accessDelivery?.auth && {
          login: accessDelivery.auth.login,
          logout: accessDelivery.auth.logout,
        },
        context: scopedContext(
          dimensionContext(
            scoped?.definitions(document.identity) ?? [],
            site?.context,
            scoped && {
              policy: scoped.policyFor(document.identity),
              identity: document.identity,
              placement: manifest.dimensionPlacements?.[document.route],
            },
          ),
          document.contextScope,
          document.provenance[0]?.source,
        ),
        ...(scoped && document.key !== "404" && { dimensionManifest: manifest }),
        navigationViews: manifest.navigationViews,
        outlineView: manifest.outlineView,
        search: searchPaths,
        dimensions: projectDimensions(dimensions),
        editions: policy,
        metadata: preview
          ? metadata?.pages[document.key]?.metadata
          : nonPublicMetadata(document.title),
      }
      if (ssr && (!contextPage || requestOnly))
        serverPages.push({
          route: contextPage ? "/" + contextPage : preview ? document.route : "/404.html",
          document,
          site: settings,
        })
      if (requestOnly && !accessDelivery && !nativeHeadings) return
      const html = await (web.renderPage ?? web.render)(
        document,
        documents,
        revision,
        web.assets,
        settings,
      )
      return mount ? mount.mountHtml(html, prefix) : html
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("site.labels"))
        throw new DocsError("DOCS_SITE_INVALID", error.message, { field: "site.labels" })
      throw error
    }
  }
  // Write as outputs are produced, with up to 32 writes in flight and each directory created once. Writing one file
  // at a time with a mkdir before each dominated build time at a thousand pages; holding every output until the end
  // would make memory grow with the site.
  const directories = new Map<string, Promise<unknown>>()
  const inFlight: Promise<void>[] = []
  let writeError: unknown
  async function write(file: string, contents: string | Uint8Array) {
    const target = join(output, file)
    const directory = dirname(target)
    let ready = directories.get(directory)
    if (!ready) directories.set(directory, (ready = mkdir(directory, { recursive: true })))
    inFlight.push(
      ready
        .then(() => writeFile(target, contents))
        .catch((error) => {
          writeError ??= error
        }),
    )
    if (inFlight.length >= 32) await flush()
  }
  async function flush() {
    await Promise.all(inFlight.splice(0))
    if (writeError !== undefined) throw writeError
  }
  if (redirects.length) manifest.redirects = redirects
  const { index, report } = semantics
  // An isolated dev mount only needs the selected SSR page, its context variants and assets.
  // Never encode or activate whole-site indexes from metadata-only siblings.
  if (previewRoute && web) {
    if (publicFiles) checkPublic(publicFiles, documents, redirects)
    const document = documents.find((page) => page.route === previewRoute)!
    const languages = [
      ...new Set(
        documents.flatMap(({ identity }) =>
          identity.dimensions[localeKey] ? [identity.dimensions[localeKey]] : [],
        ),
      ),
    ]
    searchPaths = pathsFor(languages.length > 1 ? languages.sort() : [])
    await render(web, document, { root, preview: true })
    for (const { requested, file } of contextualPages.get(document.route) ?? [])
      await render(web, document, {
        root,
        preview: true,
        renderContext: requested,
        contextPage: file,
      })
    await web.prepareSsr(serverStage(output), {
      requestOnly: true,
      documents,
      revision,
      pages: serverPages,
    })
    for (const [path, bytes] of sourceAssets ?? []) await write(path, bytes)
    for (const [path, bytes] of snapshot?.publicAssets ?? []) await write(path.slice(7), bytes)
    await write("manifest.json", JSON.stringify(manifest))
    await flush()
    return
  }
  if (!report) throw new Error("Missing publication contract report")
  const semantic = builders.semantic
    ? builders.semantic(index)
    : encodeSemanticShards(index, { digest })
  manifest.semantic = semantic.pointer
  const dependencies = canonicalJson({
    ...buildSourceIndex(index),
    ...(snapshot?.publicAssets.size && {
      publicAssets: assetReaders(documents, new Set(snapshot.publicAssets.keys()), "public"),
    }),
    ...(sourceAssets?.size && {
      sourceAssets: assetReaders(
        documents,
        new Set([...sourceAssets.keys()].map((path) => "/" + path)),
        "",
      ),
    }),
  })
  manifest.dependencies = { path: "dependencies.json", revision: digest(dependencies) }
  manifest.contracts = {
    path: "contracts.json",
    configRevision: digest(canonicalJson(contracts ?? {})),
    status: report.status,
    ...report.summary,
  }
  const records = selected.targets.has("search")
    ? (builders.search ?? searchRecords)(documents, searchCode)
    : []
  const nativeHeadings = new Map<string, NonNullable<(typeof records)[number]["subheadings"]>>()
  function searchOutput(entries: Readonly<typeof records>) {
    const search = indexSearchRecords(entries, localeKey)
    const text = canonicalJson(search)
    manifest.search = {
      path: "search.json",
      revision: digest(text),
      entries: search.entries.length,
    }
    return text
  }
  const searchText = selected.targets.has("search") ? searchOutput(records) : undefined
  // The site's search box loads only its page's locale; agents and other readers use the full index.
  // The site's search box reads a static, sharded index per locale (or one, "all", for a site in one language) and
  // fetches only what a query needs; search.json stays whole for agents and docs eval.
  const languages = [
    ...new Set(
      records.flatMap((record) => (record.context[localeKey] ? [record.context[localeKey]] : [])),
    ),
  ].sort()
  const locales = languages.length > 1 ? languages : []
  // Pages narrow site search by their `tags` frontmatter. Only the site's index carries them, so search.json, agent
  // search and the evaluation stay as they are.
  const pageTags = new Map(
    documents.flatMap((document) => {
      const tags = document.meta?.tags
      const valid = Array.isArray(tags)
        ? [
            ...new Set(
              tags
                .filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "")
                .map((tag) => tag.trim()),
            ),
          ]
        : []
      return valid.length ? [[document.route, valid] as const] : []
    }),
  )
  searchPaths = pathsFor(locales)
  if (snapshot && !accessDelivery)
    manifest.snapshot = {
      schemaVersion: 1,
      revision: snapshot.revision,
      sourceMapRevision: digest(canonicalJson(snapshotSourceMap(snapshot))),
      ...(snapshot.environment && { environmentRevision: snapshot.environment.revision }),
      presentationRevision: presentationRevision(
        site,
        redirects,
        dimensions,
        editions,
        folderTitles,
        urls,
        dimensionDeclarations,
      ),
      projectionInputs: web?.projectionInputs ?? {},
      roles: {
        ...Object.fromEntries(
          [
            ...Object.keys(web?.projectionInputs ?? {}),
            ...snapshot.publicAssets.keys(),
            ...[...snapshot.files.keys()].filter(webEnvironmentInput),
          ].map((path) => [path, "projection" as const]),
        ),
        ...sourceRoles,
      },
      ...toolchainState(snapshot.files),
    }
  const writeHeadingMarkdown = createHeadingMarkdownWriter(write)
  try {
    if (
      web &&
      contextualPages.size &&
      publicFiles?.some(
        (file) => file === "public/__docs-context" || file.startsWith("public/__docs-context/"),
      )
    )
      throw new DocsError(
        "DOCS_PUBLIC_CONFLICT",
        "The Site writes contextual pages under /__docs-context/.",
        {
          source: "public/__docs-context",
        },
      )
    if (
      web &&
      scoped &&
      publicFiles?.some(
        (file) => file === "public/dimensions.json" || file.startsWith("public/dimensions.json/"),
      )
    )
      throw new DocsError(
        "DOCS_PUBLIC_CONFLICT",
        "The scoped dimension registry publishes /dimensions.json.",
        { source: "public/dimensions.json" },
      )
    if (web && scoped)
      await write(
        "dimensions.json",
        canonicalJson({
          dimensionDeclarations: manifest.dimensionDeclarations,
          dimensionPolicy: manifest.dimensionPolicy,
          dimensionPlacements: manifest.dimensionPlacements,
          ...(contextualPages.size && { contextPageDefaults }),
          persistenceId: manifest.persistenceId,
          redirects: manifest.redirects,
          ...(contextualPages.size && {
            contextPages: Object.fromEntries(
              [...contextualPages].map(([route, pages]) => [
                route,
                pages.map(({ context, file }) => ({ context, file })),
              ]),
            ),
          }),
          documents: manifest.documents.map(
            ({ identity, route, availability, when, contextDefaults, contextVariants }) => ({
              identity,
              route,
              ...(availability && { availability }),
              ...(when && { when }),
              ...(contextDefaults && { contextDefaults }),
              ...(contextVariants && {
                contextVariants: contextVariants.map(({ context }) => ({ context })),
              }),
            }),
          ),
        }),
      )
    let home: string | undefined
    const hasHome = documents.some((document) => document.route === "/")
    const fullText: Parameters<typeof llmsFullText>[0][number][] = []
    const defaultContext = documents.some((document) => document.availability || document.when)
      ? createDimensionInspector(manifest)
      : undefined
    const defaultDocuments: typeof manifest.documents = []
    for (const [index, document] of documents.entries()) {
      if (web)
        for (const section of document.sections) {
          for (const { example } of section.artifacts) {
            if (
              example &&
              !example.variants &&
              example.preview?.layout !== "code" &&
              !example.framework &&
              // Controlled previews execute the component export. The companion can be a raw source asset.
              !web.examples.has(example.controls?.source ?? example.source)
            )
              throw new DocsError(
                "DOCS_PROJECTION_MISSING",
                "No build target for the interactive Solid example.",
                {
                  source: example.controls?.source ?? example.source,
                  section: section.id,
                  document: document.key,
                },
              )
          }
        }
      const listed = manifest.documents[index]!
      if (web) {
        const captureHeadings = !!(
          records.length &&
          web.staticNativeHeadings &&
          document.nativeView &&
          !document.nativeView.interactive &&
          !document.nativeView.semantic &&
          document.sections.every((section) =>
            section.artifacts.every((artifact) => !artifact.markdown.trim()),
          )
        )
        const rendered = await render(web, document, {
          root,
          preview: true,
          nativeHeadings: captureHeadings,
        })
        home ??= rendered
        if (rendered !== undefined && captureHeadings) {
          const headings = web.staticNativeHeadings!(rendered)
          if (headings.length) nativeHeadings.set(document.route, headings)
        }
        if (rendered !== undefined && (!requestOnly || accessDelivery))
          await write(`${document.route}index.html`, rendered)
        for (const { requested, file } of contextualPages.get(document.route) ?? []) {
          const variant = await render(web, document, {
            root,
            preview: true,
            renderContext: requested,
            contextPage: file,
          })
          if (variant !== undefined) await write(file, variant)
        }
      }
      const pageMarkdown = markdown(documentMarkdown(document))
      if (
        (!document.availability && !document.when) ||
        defaultContext?.inspect(document.identity, { edition: document.identity.dimensions })
          .document
      ) {
        defaultDocuments.push(listed)
        fullText.push({
          route: prefix + document.route,
          dimensions: document.identity.dimensions,
          markdown: pageMarkdown,
        })
      }
      await writeDocumentMarkdown(
        listed,
        document,
        write,
        markdown,
        pageMarkdown,
        writeHeadingMarkdown,
      )
    }
    if (web) {
      if (!hasHome && (!requestOnly || accessDelivery))
        await write("index.html", home ?? redirectHtml(prefix + "/manifest.json"))
      // Static hosts (Netlify, Cloudflare Pages, GitHub Pages) serve 404.html for unknown URLs; give it the site's navigation
      // and search so a reader who follows a dead link can find the page. It has no canonical URL and is not in the manifest.
      const notFound: Document = {
        identity: { scope: "site", id: "404", dimensions: {} },
        key: "404",
        route: "/404/",
        title: "Page not found",
        mode: "markdown",
        omitted: [],
        provenance: [],
        sections: [
          {
            id: "body",
            artifacts: [
              {
                provenance: [],
                markdown:
                  "No page lives at this address. It may have moved: search the documentation, or start from [the home page](/).",
                html: '<p>No page lives at this address. It may have moved: search the documentation, or start from <a href="/">the home page</a>.</p>',
              },
            ],
          },
        ],
      }
      const notFoundHtml = await render(web, notFound, {})
      if (notFoundHtml !== undefined) await write("404.html", notFoundHtml)
      if (ssr) {
        const first = serverPages[0]
        if (documents.length && !hasHome && first && first.route !== "/")
          serverPages.push({ ...first, route: "/" })
        await web.prepareSsr(serverStage(output), {
          requestOnly,
          documents,
          revision,
          pages: serverPages,
          ...(accessDelivery && { protected: true }),
          ...(metadata?.deferred && { og: metadata.deferred }),
        })
      }
      await write("content/404/index.md", markdown(documentMarkdown(notFound)))
    }
    for (const file of semantic.files) await write(file.path, file.text)
    await write("dependencies.json", dependencies + "\n")
    const contractText = canonicalJson(report)
    await write("contracts.json", contractText + "\n")
    const indexed = nativeHeadings.size
      ? records.map((record) => {
          const headings = nativeHeadings.get(record.route.split("#")[0]!)
          if (!headings) return record
          const text = headings.map((heading) => heading.text).join(" ")
          return {
            ...record,
            text,
            subheadings: headings,
            origin: "native-ssr-headings" as const,
            snippet: text.slice(0, 180),
          }
        })
      : records
    if (searchText !== undefined)
      await write("search.json", (nativeHeadings.size ? searchOutput(indexed) : searchText) + "\n")
    const routeProducts = new Map<string, Set<string>>()
    const routeProductSections = new Map<string, Set<string>>()
    visitProductDocuments(manifest.navigationViews ?? [], (product, _document, href, section) => {
      const route = href.split("#")[0]!
      const products = routeProducts.get(route) ?? new Set<string>()
      products.add(product)
      routeProducts.set(route, products)
      if (section) {
        const sections = routeProductSections.get(route) ?? new Set<string>()
        sections.add(section)
        routeProductSections.set(route, sections)
      }
    })
    const siteRecords =
      prefix || pageTags.size || routeProducts.size
        ? indexed.map((record) => {
            const route = record.route.split("#")[0]!
            const tags = pageTags.get(route)
            const products = routeProducts.get(route)
            const productSections = routeProductSections.get(route)
            return {
              ...record,
              route: prefix + record.route,
              ...(tags && { tags }),
              ...(products && { products: [...products] }),
              ...(productSections && { productSections: [...productSections] }),
            }
          })
        : indexed
    const searchSets: [string, typeof records][] = locales.length
      ? locales.map((locale) => [
          locale,
          siteRecords.filter(
            (record) =>
              record.context[localeKey] === undefined || record.context[localeKey] === locale,
          ),
        ])
      : [["all", siteRecords]]
    if (scoped && locales.length) searchSets.push(["all", siteRecords])
    // Section filters use the navigation's labels, in the index's language.
    if (web)
      for (const [key, set] of searchSets)
        for (const [path, bytes] of await web.search(set, {
          localeDimension: localeKey,
          labels: localizedTitles(titles, key === "all" ? undefined : key, policy.defaultLocale),
        }))
          await write(`search/${key}/${path}`, bytes)
    if (web && metadata) {
      for (const [path, bytes] of metadata.files) {
        if (publicFiles?.includes("public/" + path) || sourceAssets?.has(path))
          throw new DocsError(
            "DOCS_PUBLIC_CONFLICT",
            "A project asset collides with a generated metadata artifact.",
            { source: path },
          )
        await write(path, bytes)
      }
      await write("metadata.json", canonicalJson(metadata.pages) + "\n")
    } else if (web && site?.url !== undefined)
      await write("sitemap.xml", sitemap(site.url, documents, localeKey, policy.defaultLocale))
    const deliveryRedirects = redirects.map(({ from, to }) => ({
      from,
      to: to.startsWith("/") ? prefix + to : to,
    }))
    if (web)
      for (const { from, to } of deliveryRedirects)
        await write(`${from.slice(1)}index.html`, redirectHtml(to))
    if (web && deliveryRedirects.length)
      await write(
        "_redirects",
        hostRedirects(deliveryRedirects.map(({ from, to }) => ({ from: prefix + from, to }))),
      )
    for (const [path, bytes] of sourceAssets ?? []) await write(path, bytes)
    for (const [path, bytes] of snapshot?.publicAssets ?? [])
      await write(path.slice("public/".length), bytes)
    if (selected.custom.size) {
      const deliveries = []
      const byKey = new Map(documents.map((doc) => [doc.key, doc]))
      const pkg = JSON.parse(snapshot?.files.get("package.json")?.text ?? "{}") as {
        name?: unknown
        version?: unknown
      }
      const host = {
        ...(typeof pkg.name === "string" &&
          typeof pkg.version === "string" && { package: { name: pkg.name, version: pkg.version } }),
        markdown(identity: import("@docs-sdk-dev/reader").Identity, sectionId?: string) {
          const doc = byKey.get(documentKey(identity))
          if (!doc) return
          if (sectionId === undefined) return markdown(documentMarkdown(doc))
          const section = doc.sections.find((item) => item.id === sectionId)
          if (section) return markdown(sectionMarkdown(section))
        },
      }
      for (const adapter of selected.custom.values()) {
        const files = []
        for (const [name, bytes] of Object.entries(
          await adapter.deliver(structuredClone(manifest), host),
        )) {
          if (!isPublicationPath(name))
            throw new DocsError("DOCS_PUBLICATION_INVALID", "Invalid delivery path.", {
              source: name,
            })
          const path = `delivery/${adapter.id}/${name}`
          if (publicFiles?.includes("public/" + path) || sourceAssets?.has(path))
            throw new DocsError(
              "DOCS_PUBLICATION_INVALID",
              "Delivery path conflicts with an asset.",
              { source: path },
            )
          files.push(path)
          await write(path, bytes)
        }
        deliveries.push({
          id: adapter.id,
          version: adapter.version,
          requires: [...new Set(adapter.requires)].sort(),
          files: files.sort(),
        })
      }
      manifest.projections.deliveries = deliveries
    }
    if (web && site?.agent) {
      for (const route of [
        ...(accessDelivery?.documents ?? documents).map((page) => page.route),
        ...(accessDelivery?.definition.redirects ?? manifest.redirects ?? []).map(
          (rule) => rule.from,
        ),
      ])
        if (isAgentApiPath(route))
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "The agent interface reserves /api and /api/v1/.",
            {
              source: route,
            },
          )
      for (const path of snapshot?.publicAssets.keys() ?? [])
        if (isAgentApiPath(path.slice("public".length)))
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "The agent interface reserves /api and /api/v1/.",
            { source: path },
          )
      const agent = prepareAgentPublication(
        manifest,
        title,
        site.url,
        snapshot?.publicAssets ?? new Map(),
      )
      for (const [path, content] of agent)
        await write(path, /\.md$|\.txt$/.test(path) ? markdown(content) : content)
    }
    await write("manifest.json", JSON.stringify(manifest) + "\n")
    await write(
      "llms.txt",
      markdown(
        llmsText(
          { ...manifest, documents: defaultDocuments },
          title,
          localizedTitles(titles, policy.defaultLocale),
          "/llms-full.txt",
        ) +
          (manifest.agent?.indexes.length
            ? "\n## Focused indexes\n\n" +
              manifest.agent.indexes
                .map((path) => "- [" + path.split("/")[0] + "](/" + path + ")")
                .join("\n") +
              "\n"
            : ""),
      ),
    )
    await write("llms-full.txt", llmsFullText(fullText, title))
  } finally {
    await flush()
  }
}

export async function withDelivery(
  root: string,
  snapshot: Snapshot,
  documents: Document[],
  options: Pick<
    OutputOptions,
    | "accessDelivery"
    | "dev"
    | "dimensionDeclarations"
    | "dimensions"
    | "editions"
    | "projectDefinition"
    | "publication"
    | "site"
  >,
  run: (output: string, web?: WebBuild) => Promise<void>,
  stateRoot = root,
  withWeb?: WithWeb,
  prepared?: ReturnType<typeof planProjectPublication>,
) {
  const plan =
    prepared ??
    planProjectPublication(
      snapshot,
      documents,
      options.accessDelivery ? undefined : options.projectDefinition,
      options.publication,
    )
  if (!options.accessDelivery && plan.access) throw staticAccessError()
  if (plan.targets.targets.has("web")) {
    if (!withWeb)
      throw new DocsError(
        "DOCS_WEB_ADAPTER_MISSING",
        "Install @docs-sdk-dev/site to build or validate Web output.",
      )
    return withWeb(
      root,
      snapshot,
      documents,
      async (web) => {
        await rm(join(web.output, ".vite/manifest.json"), { force: true })
        await run(web.output, web)
      },
      options.site?.theme,
      stateRoot,
      options.accessDelivery?.plan,
      options.projectDefinition?.persistenceModules,
      options.projectDefinition?.site ?? options.site,
      options.dev,
      options.projectDefinition?.siteThemes,
      {
        dimensionDeclarations:
          options.dimensionDeclarations ?? options.projectDefinition?.dimensionDeclarations,
        dimensions: options.dimensions ?? options.projectDefinition?.dimensions,
        editions: options.editions ?? options.projectDefinition?.editions,
      },
    )
  }
  const directory = resolve(stateRoot, ".docs-sdk")
  await mkdir(directory, { recursive: true })
  const stage = await mkdtemp(join(directory, "portable-"))
  try {
    await run(stage)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

export function publicationOptions(
  definition: import("./load-config.js").ProjectDefinition,
): Omit<OutputOptions, "snapshot"> {
  const {
    relations,
    entities,
    publishedSources,
    sourceAssets,
    contracts,
    contractRules,
    site,
    registry,
    publication,
    dimensionDeclarations,
    redirects,
    dimensions,
    editions,
    urls,
  } = definition
  return {
    relations,
    entities,
    publishedSources,
    sourceAssets,
    contracts,
    contractRules,
    site,
    registry,
    publication,
    dimensionDeclarations,
    redirects,
    dimensions,
    editions,
    urls,
    outlineViews: definition.outlineViews,
    projectDefinition: definition,
  }
}

function staticAccessError() {
  return new DocsError(
    "DOCS_ACCESS_DELIVERY",
    "This publication requires request-time authorization. Build with docs build --ssr and deploy the matching server directory.",
  )
}

export const siteAccessFile = "access.json"
export const siteAccessAssets = "access-assets"

export interface StoredSiteAccess {
  format: 1
  revision: string
  plan: PublicationAccessPlan
  documents: Document[]
  auth?: SiteAuth
  environment?: string[]
  site: Pick<
    Parameters<import("./web-adapter.js").SiteRender>[4],
    "title" | "labels" | "sidebar" | "persistenceId"
  >
  presentation?: Parameters<typeof import("./web-publication.js").createWebPublicationView>[2]
  origin?: string
}

async function storeSiteAccess(
  output: string,
  revision: string,
  snapshot: Snapshot,
  delivery: AccessDelivery,
  prepareCode?: WebBuild["prepareCode"],
) {
  const directory = serverStage(output)
  const { definition, plan } = delivery
  const { root, title, sidebar } = siteSettings(definition.site)
  const stored: StoredSiteAccess = {
    format: 1,
    revision,
    plan,
    documents: prepareCode?.(delivery.documents) ?? delivery.documents,
    auth: delivery.auth,
    environment: Object.keys(snapshot.environment?.values ?? {}),
    site: {
      title,
      sidebar,
      labels: definition.site?.labels,
      persistenceId: definition.site?.persistenceId,
    },
    presentation: {
      context: definition.site?.context,
      persistenceId: definition.site?.persistenceId,
      outline: definition.site?.outline,
      outlineViews: definition.outlineViews,
      searchCode: definition.site?.searchCode,
      dimensions: definition.dimensions,
    },
    ...(root && { origin: new URL(root).origin }),
  }
  await writeFile(join(directory, siteAccessFile), JSON.stringify(stored), { mode: 0o600 })
  const assets = publicationAssetBytes(definition, snapshot)
  for (const path of plan.privateAssets) {
    const name = path.slice(1)
    if (!path.startsWith("/") || !isPublicationPath(name))
      throw new DocsError("DOCS_ACCESS_INVALID", "Protected asset needs a safe publication path.", {
        source: path,
      })
    const bytes = assets.get(path)
    if (bytes === undefined)
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        "Protected asset is missing from the build inputs.",
        { source: path },
      )
    const target = join(directory, siteAccessAssets, name)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes, { mode: 0o600 })
  }
}

export async function preparePublication(
  output: string,
  web: WebBuild | undefined,
  snapshot: Snapshot,
  documents: Document[],
  options: Omit<OutputOptions, "snapshot">,
  builders: OutputBuilders = {},
  prepared?: ReturnType<typeof planProjectPublication>,
) {
  const { accessDelivery, projectDefinition } = options
  if (
    !accessDelivery &&
    (prepared
      ? prepared.access
      : projectDefinition && planPublicationAccess(projectDefinition, documents, snapshot))
  )
    throw staticAccessError()
  if (accessDelivery && (!options.ssr || !web?.accessBundleRevision)) throw staticAccessError()
  // The revision names the published directory, so it covers the renderer, scripts and styles as well as the
  // content: otherwise a changed web adapter with unchanged content would find its revision already published and
  // keep serving the old pages.
  const {
    sourceAssets,
    publication,
    registry,
    accessDelivery: _delivery,
    projectDefinition: _project,
    metadataRoot,
    metadata: _metadata,
    onOgCache,
    dev: _dev,
    site: configuredSite,
    ...settings
  } = options
  const assetDigests = Object.fromEntries(
    [...(sourceAssets ?? [])].map(([path, bytes]) => [path, digest(bytes)]),
  )
  const semantics = validateSemantics(
    documents,
    {
      ...options,
      snapshot,
      ...(accessDelivery && { registry: accessDelivery.definition.registry }),
    },
    builders.entities?.build,
  )
  const serverRevision =
    options.ssr && web ? await web.prepareSsrBundle(serverStage(output)) : undefined
  const site = siteSettings(options.site)
  const metadata =
    web &&
    (await prepareMetadata({
      documents,
      root: metadataRoot,
      snapshot,
      site: { name: site.title, root: site.root, image: site.image },
      definition: accessDelivery?.definition ?? projectDefinition,
      access: accessDelivery,
      runtime: options.ssr,
      onOgCache,
    }))
  const metadataRevision =
    metadata &&
    digest(
      canonicalJson([
        metadata.pages,
        [...metadata.files].map(([path, bytes]) => [path, digest(bytes)]),
        metadata.deferred,
      ]),
    )
  const defaultSidebar = site.sidebar === undefined ? "scoped" : undefined
  const revision = digestCanonicalArray([
    "artifact-inventory-v13",
    ...(options.requestOnly ? ["on-demand-code-blocks"] : []),
    snapshot.revision,
    documents,
    web?.identity ?? "portable",
    web?.projectionInputs ?? {},
    semantics.report,
    {
      ...settings,
      // The rendered bundles and captured inputs pin advanced build options.
      ...(configuredSite && {
        site: Object.fromEntries(
          Object.entries(configuredSite).filter(([name]) => name !== "vite"),
        ),
      }),
      ...(serverRevision && { serverRevision }),
      ...(metadataRevision && { metadataRevision }),
      ...(accessDelivery && {
        accessRevision: digest(
          canonicalJson([
            accessDelivery.plan,
            accessDelivery.documents,
            web!.accessBundleRevision,
            [...(accessDelivery.definition.sourceAssets ?? [])].map(([path, bytes]) => [
              path,
              digest(bytes),
            ]),
          ]),
        ),
      }),
      ...(registry && { registry: registry.descriptor }),
      ...(publication && {
        publication: publication.targets.map((item) =>
          typeof item === "string" ? item : [item.id, item.version, item.requires],
        ),
      }),
      ...(defaultSidebar && { defaultSidebar }),
      ...(sourceAssets?.size && { assetDigests }),
    },
  ])
  const publicFiles =
    accessDelivery &&
    new Map(
      [...snapshot.publicAssets].filter(([path]) => accessDelivery.view.allowsAsset(path.slice(6))),
    )
  const publicSnapshot = publicFiles
    ? {
        ...snapshot,
        files: new Map(
          [...snapshot.files].filter(
            ([path]) => !path.startsWith("public/") || publicFiles.has(path),
          ),
        ),
        publicAssets: publicFiles,
      }
    : snapshot
  await writeOutputs(
    output,
    documents,
    revision,
    web,
    { ...options, snapshot: publicSnapshot, metadata: metadata || undefined },
    builders,
    semantics,
    prepared?.targets,
  )
  if (accessDelivery)
    await storeSiteAccess(output, revision, snapshot, accessDelivery, web?.prepareCode)
  const sealed = await sealArtifacts(output, revision)
  for (const [path, file] of publicSnapshot.files)
    if (
      path.startsWith("public/") &&
      sealed.inventory.files[path.slice(7)]?.sha256 !== file.revision
    )
      throw new DocsError(
        "DOCS_ARTIFACT_INTEGRITY",
        "Copied public asset differs from the captured input.",
        { source: path },
      )
  const assetReceipts = [
    ...(options.publishedSources ?? []).map(({ adapter, assets }) => ({ id: adapter, assets })),
  ]
  for (const source of assetReceipts) {
    for (const asset of source.assets ?? []) {
      const file = sealed.inventory.files[asset.path]
      if (
        !file ||
        file.bytes !== asset.bytes ||
        (asset.revision !== undefined && file.sha256 !== asset.revision)
      )
        throw new DocsError(
          "DOCS_ARTIFACT_INTEGRITY",
          `Asset differs from Source ${source.id}'s receipt.`,
          { source: asset.path },
        )
    }
  }
  return sealed
}

export async function publish(
  root: string,
  snapshot: Snapshot,
  documents: Document[],
  options: Omit<OutputOptions, "snapshot"> = {},
  builders: OutputBuilders = {},
  stateRoot = root,
  withWeb?: WithWeb,
  accessSsr = false,
  observeDocuments?: (previous: PublicationRecord, current: PublicationRecord) => Promise<void>,
) {
  const definition = options.projectDefinition
  const delivery = planProjectPublication(snapshot, documents, definition, options.publication)
  const { targets, access: plan } = delivery
  if (accessSsr) options = { ...options, dev: true, ...(plan && { ssr: true }) }
  if (options.ssr && !targets.targets.has("web"))
    throw new DocsError(
      "DOCS_PUBLICATION_INVALID",
      "Request-time Site rendering requires the web publication target.",
    )
  const total = documents.length
  if (definition && plan) {
    if (!options.ssr || !withWeb) throw staticAccessError()
    if (targets.custom.size)
      throw new DocsError(
        "DOCS_ACCESS_DELIVERY",
        "Custom publication targets require an access-aware delivery host.",
      )
    const { index } = validateSemantics(
      documents,
      { ...options, snapshot },
      builders.entities?.build,
    )
    const view = preparePublicPublicationView(plan, definition, documents, index, snapshot)
    const files = [
      ...(assetFiles(snapshot, definition.sourceAssets) ?? []),
      ...plan.privateAssets
        .filter((path) => path.startsWith("/protected-assets/"))
        .map((path) => "public" + path),
    ]
    const reserved = (path: string) => path === "/api/docs" || path.startsWith("/api/docs/")
    if (
      files.some((file) => reserved(file.slice(6))) ||
      documents.some((document) => reserved(document.route)) ||
      definition.redirects?.some((rule) => reserved(rule.from))
    )
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        "The /api/docs path is reserved by the access-aware Site.",
      )
    const auth = siteAuth(definition.site, documents, definition.redirects ?? [], files)
    const accessDelivery = { plan, view, definition, documents, auth, files }
    const publicAssets = new Map(
      [...(definition.sourceAssets ?? [])].filter(([path]) => view.allowsAsset("/" + path)),
    )
    const publicScopes = new Set(
      view.documents.flatMap(({ identity }) =>
        identity.scope.split("/").map((_, index, parts) => parts.slice(0, index + 1).join("/")),
      ),
    )
    const site = definition.site
    const navigation = site?.navigation
    options = {
      ...options,
      accessDelivery,
      entities: view.entities,
      relations: view.relations,
      sourceAssets: publicAssets,
      publishedSources: undefined,
      contracts: undefined,
      contractRules: undefined,
      registry: undefined,
      dimensionDeclarations: view.dimensionDeclarations,
      editions: view.editions,
      site: site && {
        url: site.url,
        theme: site.theme,
        persistenceId: site.persistenceId,
        motion: site.motion,
        ...(!plan.siteRestricted && {
          title: site.title,
          searchCode: site.searchCode,
          agent: site.agent,
          labels: site.labels,
          context: site.context,
          image:
            site.image?.startsWith("/") && !view.allowsAsset(site.image) ? undefined : site.image,
          editUrl: site.editUrl,
          githubUrl: site.githubUrl,
          navigation: navigation && {
            sidebar: navigation.sidebar,
            titles:
              navigation.titles &&
              Object.fromEntries(
                Object.entries(navigation.titles).filter(([scope]) => publicScopes.has(scope)),
              ),
          },
        }),
      },
    }
    documents = view.documents
  } else if (definition?.site?.auth !== undefined) {
    siteAuth(
      definition.site,
      documents,
      definition.redirects ?? [],
      assetFiles(snapshot, definition.sourceAssets),
    )
    throw new DocsError(
      "DOCS_ACCESS_INVALID",
      "Configure Site authentication endpoints with a request-authorized publication.",
      { field: "site.auth" },
    )
  }
  options = { ...options, metadataRoot: root }
  let revision = ""
  let inventoryRevision = ""
  let compiledExamples = 0
  let webCache: "hit" | "miss" | "off" = "off"
  let webCacheReason: string | undefined
  let devProxy: WebBuild["devProxy"]
  let previousPublication: PublicationRecord | undefined
  let currentPublication: PublicationRecord | undefined
  await withDelivery(
    root,
    snapshot,
    documents,
    options,
    async (output, web) => {
      webCache = web?.cache ?? "off"
      webCacheReason = web?.cacheReason
      devProxy = web?.devProxy
      compiledExamples = web?.compiledExamples ?? 0
      const sealed = await preparePublication(
        output,
        web,
        snapshot,
        documents,
        options,
        builders,
        delivery,
      )
      revision = sealed.inventory.buildRevision
      inventoryRevision = sealed.revision
      const server = options.ssr ? await sealArtifacts(serverStage(output), revision) : undefined
      await withPublicationLock(stateRoot, async () => {
        if ((await capture(root)).revision !== snapshot.revision)
          throw new Error("Sources changed during build. Retry.")
        for (const [key, revision] of Object.entries(web?.projectionInputs ?? {})) {
          if (
            key.startsWith(themePackagePrefix) &&
            (await captureThemePackage(root, key.slice(themePackagePrefix.length)))?.revision !==
              revision
          )
            throw new Error("Theme package changed during build. Retry.")
        }
        const dist = resolve(stateRoot, "dist")
        const versions = join(dist, "revisions")
        await mkdir(versions, { recursive: true })
        const target = join(versions, revision)
        try {
          await rename(output, target)
        } catch (error) {
          if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? ""))
            throw error
          await verifyLocalPublication(target, inventoryRevision)
        }
        if (server) {
          const servers = join(dist, "server")
          await mkdir(servers, { recursive: true })
          try {
            await rename(serverStage(output), join(servers, revision))
          } catch (error) {
            if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? ""))
              throw error
            await verifyLocalPublication(join(servers, revision), server.revision)
          }
        }
        if (observeDocuments && !plan)
          previousPublication = await activePublicationRecord(stateRoot).catch(() => undefined)
        const record: PublicationRecord = {
          schemaVersion: 1,
          revision: snapshot.revision,
          buildRevision: revision,
          inventoryRevision,
          files: snapshotSourceMap(snapshot),
        }
        await activatePublication(stateRoot, record)
        currentPublication = record
      })
    },
    stateRoot,
    withWeb,
    delivery,
  )
  if (
    previousPublication &&
    currentPublication &&
    previousPublication.inventoryRevision !== currentPublication.inventoryRevision
  )
    await observeDocuments?.(previousPublication, currentPublication)
  // Assigned inside the callback, so TypeScript would narrow it to its initial value.
  const basePath = siteBasePath(options.site?.url)
  return {
    ...(basePath && { basePath }),
    ...(options.ssr && { serverDirectory: "dist/server/" + revision }),
    buildRevision: revision,
    inventoryRevision,
    documents: total,
    directory: "dist/site",
    compiledExamples,
    webCache: webCache as "hit" | "miss" | "off",
    ...(webCacheReason && { webCacheReason }),
    ...(devProxy && { devProxy }),
  }
}

/** Stage a single route outside publication history. Only the dev host can open it. */
export async function prepareDevRoute(
  root: string,
  stateRoot: string,
  directory: string,
  snapshot: Snapshot,
  definition: import("./load-config.js").ProjectDefinition,
  documents: Document[],
  route: string,
  withWeb: WithWeb,
) {
  const options = publicationOptions(definition)
  const plan = planProjectPublication(snapshot, documents, definition, options.publication)
  const target = documents.find((page) => page.route === route)
  if (!target || plan.access || plan.targets.custom.size || !plan.targets.targets.has("web")) return
  const revision = digest(canonicalJson([snapshot.revision, route]))
  const site = siteSettings(definition.site)
  const metadata = await prepareMetadata({
    documents,
    previewRoute: route,
    root,
    snapshot,
    site: { name: site.title, root: site.root, image: site.image },
    definition,
    runtime: true,
  })
  const { index } = analyzeProjectSemantics(documents, definition, { derivations: false })
  await withDelivery(
    root,
    snapshot,
    documents,
    { ...options, dev: true },
    async (output, web) => {
      if (!web) throw new Error("Missing SSR adapter")
      await web.prepareSsrBundle(serverStage(output))
      await writeOutputs(
        output,
        documents,
        revision,
        web,
        { ...options, snapshot, ssr: true, requestOnly: true, metadata },
        {},
        { index },
        plan.targets,
        route,
      )
      await mkdir(join(directory, "dist/server"), { recursive: true })
      await rename(serverStage(output), join(directory, "dist/server", revision))
      await rename(output, join(directory, revision))
    },
    stateRoot,
    withWeb,
    plan,
  )
  const sealed = await sealArtifacts(join(directory, revision), revision)
  return {
    revision,
    files: Object.keys(sealed.inventory.files).filter((file) => file !== "manifest.json"),
  }
}
