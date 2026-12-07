import { localeDimension } from "@docs-sdk-dev/reader"
import { accessRules, type AccessDefinition, type AccessRules } from "@docs-sdk-dev/core/access"
import {
  compileNavigationViews,
  DocsError,
  matchesMetadataSelector,
  metadataImageReferences,
  planAccessView,
  publicAccessView,
  requestAccessView,
  type AccessViewPlan,
  type AccessView,
  type Document,
  type SemanticIndex,
} from "@docs-sdk-dev/core"
import { isPublicationPath } from "@docs-sdk-dev/reader"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project.js"
import { pageTitles, projectRedirects } from "./project.js"
import { validatePublishedDimensionValues } from "./dimension-values.js"
import { digest } from "./digest.js"
import {
  metadataDocumentSidecars,
  metadataSourceAsset,
  readMetadataAsset,
} from "./metadata-inputs.js"

export type PublicationAccessPlan = AccessViewPlan
export type PublicationAccessView = AccessView

type AccessProject = Pick<
  ProjectDefinition,
  | "access"
  | "assetAccess"
  | "site"
  | "publication"
  | "sourceAssets"
  | "entities"
  | "privateFacts"
  | "relations"
  | "registry"
  | "redirects"
  | "editions"
  | "dimensions"
  | "urls"
  | "inheritedAssetAccess"
  | "metadataLayers"
>

export function publicationAssetBytes(
  definition: Pick<AccessProject, "sourceAssets">,
  snapshot: Snapshot,
) {
  const assets = new Map<string, Uint8Array>()
  function add(path: string, bytes: Uint8Array) {
    if (assets.has(path))
      throw new DocsError("DOCS_ACCESS_INVALID", "Asset path has multiple sources.", {
        source: path,
      })
    assets.set(path, bytes)
  }
  for (const [path, bytes] of snapshot.publicAssets) add(path.slice("public".length), bytes)
  for (const [path, bytes] of definition.sourceAssets ?? []) add("/" + path, bytes)
  for (const [path, file] of snapshot.files)
    if (path.startsWith("protected-assets/"))
      add("/" + path, file.bytes?.() ?? Buffer.from(file.text))
  return assets
}

export function planPublicationAccess(
  definition: AccessProject,
  documents: readonly Document[],
  snapshot: Snapshot,
): PublicationAccessPlan | undefined {
  const {
    access,
    site,
    publication,
    assetAccess,
    inheritedAssetAccess,
    entities,
    privateFacts,
    relations,
    metadataLayers,
  } = definition
  if (
    access !== undefined &&
    (!access || typeof access.session !== "function" || !Array.isArray(access.names))
  )
    throw new DocsError(
      "DOCS_ACCESS_INVALID",
      "Use defineAccess to create the server access definition.",
      { field: "access" },
    )
  if (
    assetAccess !== undefined &&
    (!assetAccess || typeof assetAccess !== "object" || Array.isArray(assetAccess))
  )
    throw new DocsError(
      "DOCS_ACCESS_INVALID",
      "assetAccess maps published paths to access policies.",
      { field: "assetAccess" },
    )
  const siteRules = accessRules(site?.access, "site.access")
  const publicationRules = accessRules(publication?.access, "publication.access")
  const protectedFiles = [...snapshot.files.keys()].filter((path) =>
    path.startsWith("protected-assets/"),
  )
  if (
    !protectedFiles.length &&
    !access &&
    !siteRules.length &&
    !publicationRules.length &&
    !assetAccess &&
    !inheritedAssetAccess &&
    !entities?.some((entity) => entity.access?.length) &&
    !privateFacts?.some((entity) => entity.access?.length) &&
    !documents.some(
      (document) =>
        document.access?.length ||
        document.accessOrigins?.length ||
        document.entities?.some((entity) => entity.access?.length) ||
        document.sections.some(
          (section) =>
            section.access?.length || section.artifacts.some((artifact) => artifact.access?.length),
        ),
    )
  )
    return

  const bytes = publicationAssetBytes(definition, snapshot)
  const metadataAssets = new Map<string, readonly string[]>()
  const metadataOnlyAssets = new Set<string>()
  for (const document of documents) {
    const source = document.metadataSource ?? document.provenance[0]?.source ?? ""
    const atSource = [
      [document.metadata, source] as const,
      ...(metadataLayers ?? []).flatMap((layer) =>
        layer.document && matchesMetadataSelector(layer, document)
          ? [[layer.value, layer.source] as const]
          : [],
      ),
    ]
    const authored = atSource
      .flatMap(([value, origin]) =>
        metadataImageReferences(value).map((href) => metadataSourceAsset(href, origin, site?.url)),
      )
      .filter((path): path is string => path !== undefined)
    const uses = [...new Set([...authored, ...metadataDocumentSidecars(document)])].flatMap(
      (path) => {
        const route = "/" + (path.startsWith("public/") ? path.slice("public/".length) : path)
        if (bytes.has(route)) return [route]
        const input = path.startsWith("content/") && readMetadataAsset(snapshot, path)
        if (!input) return []
        bytes.set(route, input.bytes)
        metadataOnlyAssets.add(route)
        return [route]
      },
    )
    if (uses.length) metadataAssets.set(document.key, uses)
  }
  const assets = new Map<string, AccessRules>([...bytes.keys()].map((path) => [path, []]))
  const aliases = new Map<string, string[]>()
  for (const [path, content] of bytes) {
    const revision = digest(content)
    const equivalent = aliases.get(revision) ?? []
    equivalent.push(path)
    aliases.set(revision, equivalent)
  }
  function bind(path: string, rules: AccessRules) {
    if (!path.startsWith("/") || !isPublicationPath(path.slice(1)) || !assets.has(path))
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        "Access rule names an unknown asset. Use its published root-relative path.",
        { source: path, field: "assetAccess" },
      )
    assets.set(path, [...assets.get(path)!, ...rules])
  }
  for (const [path, rule] of Object.entries(assetAccess ?? {})) {
    if (rule === undefined)
      throw new DocsError("DOCS_ACCESS_INVALID", "An asset requires a named access policy.", {
        source: path,
        field: "assetAccess",
      })
    bind(path, accessRules(rule, path))
  }
  for (const [path, rules] of inheritedAssetAccess ?? [])
    bind(path.startsWith("/") ? path : "/" + path, rules)

  const redirects = projectRedirects(
    documents,
    definition.redirects,
    definition.editions,
    definition.dimensions,
    definition.urls,
  )
  const plan = planAccessView(documents, {
    access,
    enabled: !!(access && site?.auth),
    site: siteRules,
    publication: publicationRules,
    assets,
    metadataAssets,
    metadataOnlyAssets,
    assetAliases: [...aliases.values()].filter((paths) => paths.length > 1),
    url: site?.url,
    entities,
    privateFacts,
    relations,
    redirects,
    relationTypes: definition.registry && [...definition.registry.relations.values()],
  })
  for (const path of protectedFiles)
    if (!plan?.privateAssets.includes("/" + path))
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        "A file under protected-assets requires an effective access policy.",
        { source: path, field: "assetAccess" },
      )
  return plan
}

export function publicPublicationAccess(
  plan: PublicationAccessPlan,
  documents: readonly Document[],
) {
  return publicAccessView(plan, documents)
}

export function populateAccessPresentation(
  plan: PublicationAccessPlan,
  definition: ProjectDefinition,
  documents: readonly Document[],
  index: SemanticIndex,
  snapshot: Snapshot,
) {
  plan.dimensionDeclarations = [
    ...(definition.dimensionDeclarations ?? []),
    ...documents.flatMap((document) => document.dimensionDeclarations ?? []),
  ]
  plan.relations = [
    ...plan.relations.filter((edge) => edge.type !== "derivesFrom"),
    ...index.relations.flatMap((edge) =>
      edge.type === "derivesFrom"
        ? [
            {
              type: edge.type,
              source: edge.source,
              sourceContext: edge.context,
              target: edge.target,
              targetContext: edge.targetContext,
              evidence: edge.evidence,
              provenance: edge.provenance,
            },
          ]
        : [],
    ),
  ]
  plan.editions = definition.editions
  if (definition.derivedDimensionSources) {
    plan.derivedDimensionSources = definition.derivedDimensionSources
  }
  const titles = { ...pageTitles(snapshot), ...definition.site?.navigation?.titles }
  if (Object.keys(titles).length) plan.navigationTitles = titles
  plan.navigationViews = compileProjectNavigation(definition, documents, index, snapshot, titles)
}

export function projectNavigationViews(
  navigation: NonNullable<ProjectDefinition["site"]>["navigation"],
  documents: readonly Document[],
) {
  if (!navigation?.folderViews?.length) return navigation?.views
  const directories = new Set<string>(documents.length ? ["."] : [])
  for (const page of documents) {
    let directory = page.navigationDirectory ?? page.identity.scope
    while (directory && !directories.has(directory)) {
      directories.add(directory)
      directory = directory.slice(0, Math.max(0, directory.lastIndexOf("/")))
    }
  }
  const views = { ...navigation.views }
  for (const folder of navigation.folderViews)
    if (directories.has(folder.scope)) views[folder.id] = folder.build(documents, directories)
  return Object.keys(views).length ? views : undefined
}

export function compileProjectNavigation(
  definition: ProjectDefinition,
  documents: readonly Document[],
  index: SemanticIndex,
  snapshot: Snapshot,
  titles?: ReturnType<typeof pageTitles>,
) {
  const navigation = definition.site?.navigation
  const definitions = projectNavigationViews(navigation, documents)
  const views =
    definitions || definition.registry?.ordered.some((item) => item.navigation?.transform)
      ? compileNavigationViews(
          definitions,
          documents,
          index,
          definition.registry?.ordered,
          titles ?? { ...pageTitles(snapshot), ...navigation?.titles },
          definition.editions?.defaultLocale,
          localeDimension(definition.editions),
          navigation?.viewSources,
        )
      : undefined
  validatePublishedDimensionValues(definition, { navigationViews: views }, "docs.config.ts")
  return views
}

export function requestPublicationAccess(
  plan: PublicationAccessPlan,
  documents: readonly Document[],
  access: AccessDefinition,
  request: Request,
) {
  return requestAccessView(plan, documents, access, request)
}
