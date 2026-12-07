import { selectContextProjection } from "./condition.js"
import { localeDimension } from "./dimensions.js"
import {
  DocsError,
  type Identity,
  type MarkdownHeadingIndexes,
  type ProjectionLoss,
  type Provenance,
} from "./model.js"
import type { JsonValue } from "./content-schema.js"
import type { PublicationProjectionCatalog } from "./projection-catalog.js"
import { decodeArtifactInventory } from "./artifacts.js"
import type { SourceRole, SourceReceipt } from "./publication.js"
import { type Context, type Resolution, type SemanticPointer } from "./semantic.js"

import { localizedTitles, type LocalizedText, type NavigationNode } from "./directory-navigation.js"
import { indexDirectory, selectDirectory } from "./directory-sections.js"
import {
  navigationPath,
  selectNavigationView,
  filterNavigationView,
  type PublishedNavigation,
  type NavigationPlacement,
} from "./navigation-view.js"
import {
  publishedOutline,
  outlineViews,
  type OutlineContribution,
  type OutlineProjection,
  type OutlineView,
} from "./outline.js"

import {
  dimensionValueIds,
  type DimensionDefinitions,
  type PreferenceChoices,
} from "./dimensions.js"
export { type PreferenceChoices } from "./dimensions.js"

export function projectReadingChoices(
  declarations: Manifest["dimensionDeclarations"],
): PreferenceChoices {
  return Object.fromEntries(
    (declarations ?? [])
      .filter(({ owner }) => owner.kind === "project")
      .flatMap(({ definitions }) =>
        Object.entries(definitions).flatMap(([name, axis]) =>
          axis.kind === "preference" && axis.values
            ? [[name, { values: dimensionValueIds(axis.values), default: axis.default }]]
            : [],
        ),
      ),
  )
}

export function readingContext(
  policy: PreferenceChoices = {},
  requested: Context = {},
  edition: Context = {},
): Context {
  const values = { ...requested, ...edition }
  for (const [name, choice] of Object.entries(policy)) {
    if (Object.hasOwn(edition, name)) continue
    if (Object.hasOwn(requested, name) && !choice.values.includes(requested[name]!))
      throw new DocsError(
        "DOCS_CONTEXT_UNAVAILABLE",
        "Unsupported " + name + " choice: " + requested[name],
        { field: name },
      )
    if (!Object.hasOwn(requested, name) && choice.default !== undefined)
      Object.defineProperty(values, name, {
        value: choice.default,
        enumerable: true,
        writable: true,
        configurable: true,
      })
  }
  return values
}

/** Canonical route dimensions own the edition. The public pm preference selects installation examples on other pages. */
export function sharedPageContext(
  dimensions: Context,
  manager: string | null,
  parameters?: Iterable<readonly [string, string]>,
  policy?: PreferenceChoices,
): Context {
  const inherited: [string, string][] = []
  for (const [key, value] of parameters ?? []) {
    if (/^ctx\.[a-zA-Z][a-zA-Z0-9._-]*$/.test(key) && value && key !== "ctx.packageManager")
      inherited.push([key.slice(4), value])
  }
  const context: Context = Object.fromEntries(inherited)
  if (
    manager &&
    ((policy && Object.hasOwn(policy, "packageManager")) ||
      ["npm", "pnpm", "yarn", "bun"].includes(manager))
  )
    context.packageManager = manager
  return readingContext(policy, context, dimensions)
}

import {
  createDimensionInspector,
  inspectPinnedDimensions,
  resolveDocumentContext,
  type DimensionDeclaration,
  type PublishedDimensionPolicy,
  type DimensionRequest,
  type DimensionInspection,
} from "./dimension-runtime.js"
export { resolveDocumentContext } from "./dimension-runtime.js"
type ManifestSection = {
  id: string
  title?: string
  /** UTF-16 offset of this section in the complete published Markdown. */
  documentOffset?: number
  markdown: string
  provenance: Provenance[]
  /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
  outline?: OutlineContribution[]
  headings?: { id: string; text: string; depth: number }[]
  /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
  headingRanges?: readonly (readonly [number, number])[]
  /** Exact Markdown ranges for independent semantic outline anchors. */
  outlineRanges?: Record<string, readonly [number, number]>
  /** A separately inventoried artifact for a short heading in a large section. */
  headingFiles?: Record<number, string>
  /** Present when the Markdown heading order differs from the rendered anchors. */
  headingIndexes?: MarkdownHeadingIndexes
}

export interface Manifest {
  /** Discovery artifacts for the public documentation interface. */
  agent?: { indexes: readonly string[] }
  /** Stable project namespace for preference records, independent of publication URLs. */
  persistenceId?: string
  /** Confirms that this host owns the unqualified Context storage keys on its origin. */
  dimensionDeclarations?: readonly DimensionDeclaration[]
  dimensionPolicy?: PublishedDimensionPolicy
  dimensionPlacements?: Readonly<Record<string, Context>>
  dimensionGraph?: readonly import("./dimension-runtime.js").RegisteredDimension[]
  navigationTitles?: Record<string, LocalizedText>
  navigationViews?: PublishedNavigation[]
  outlineView?: OutlineView
  outlineViews?: Readonly<Record<string, OutlineView>>
  extensions?: readonly {
    id: string
    version: string
    dependencies: readonly string[]
    requires?: Readonly<Record<string, string>>
    components?: readonly string[]
    hooks?: readonly string[]
    contentTypes: readonly {
      id: string
      name: string
      version: number
      kind: string
      mdx?: string
      schema?: unknown
      outputSchema?: unknown
    }[]
    entityTypes: readonly {
      name: string
      version: number
      schema?: unknown
      outputSchema?: unknown
    }[]
    relations: readonly {
      name: string
      from: string
      to: string
      context: string
      impact: string
      cardinality?: string
      ordered?: boolean
    }[]
    dimensions?: DimensionDefinitions
    operations?: readonly { id: string; version: number; effect: string }[]
    collections: readonly string[]
    templates: readonly string[]
    outlines?: readonly string[]
    contracts: readonly string[]
  }[]
  /** Deployment URL prefix. Artifact paths and document routes remain local to this publication. */
  basePath?: string
  schemaVersion: 1
  buildRevision: string
  /** Declared by newer static publishers. Older publications have no delivery catalog. */
  projections?: PublicationProjectionCatalog
  documents: {
    key: string
    identity: Identity & { dimensions: Record<string, string> }
    route: string
    title: string
    availability?: Context
    navigationHidden?: boolean
    outlineView?: OutlineView | null
    description?: string
    /** Validated user-defined metadata for structured consumers. */
    meta?: Record<string, JsonValue>
    /** Author-selected custom metadata fields for the article header. */
    showMetadata?: readonly string[]
    /** Layout instructions consumed by Web hosts independently of custom metadata. */
    presentation?: {
      toc?: boolean
      outlineActions?: boolean
      sidebar?: string | false
      layout?: string | false
      actions?: readonly { text: string; href: string }[]
      rendererProfile?: string
    }
    origin?: {
      kind: "generated" | "overlay" | "authored"
      collection: string
      source: string
      upstreamRevision: string
      authored?: string
    }
    mode: "template" | "replacement" | "markdown"
    template?: { id: string; revision: string }
    provenance: Provenance[]
    markdown: string
    contextDefaults?: Context
    contextVariants?: { context: Context; markdown: string; sections: ManifestSection[] }[]
    sections: ManifestSection[]

    /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
    losses?: (ProjectionLoss & { section: string })[]
  }[]
  sources?: readonly SourceReceipt[]
  /** Added in M2. Absent in older builds; readers that ignore it keep working. */
  semantic?: SemanticPointer
  /**
   * Added in M3. The project snapshot the build was made from. `toolchain` is the lockfile revision; `roles` names
   * files whose change is attributed to the whole build rather than to entities.
   */
  snapshot?: {
    schemaVersion: 1
    revision: string
    sourceMapRevision?: string
    environmentRevision?: string
    presentationRevision?: string
    projectionInputs?: Record<string, string | null>
    toolchain?: string
    lockfiles?: Record<string, string>
    roles: Record<string, SourceRole>
  }
  /** Added in M3. Source path → dependent entity variants, for impact analysis. */
  dependencies?: { path: string; revision: string }
  /** Added in M4. Section-edition search index, ranked with BM25 by `createSearch`. */
  search?: { path: string; revision: string; entries: number }
  /** Added in M8. Old URLs and where they now live; each `from` has a static redirect page. */
  redirects?: { from: string; to: string }[]
  /** Added in M3. Documentation contract results for this build. */
  contracts?: {
    path: string
    configRevision?: string
    status: "pass" | "fail"
    errors: number
    warnings: number
    waived: number
  }
}

type PublishedSection = Manifest["documents"][number]["sections"][number]

/** Published entry or section metadata with its resolved Markdown and optional heading excerpt. */
export type PublishedMarkdownRead =
  | Manifest["documents"][number]
  | PublishedSection
  | (PublishedSection & { heading: NonNullable<PublishedSection["headings"]>[number] })

export function documentKey(identity: Identity) {
  return JSON.stringify([
    identity.scope,
    identity.id,
    Object.entries(identity.dimensions ?? {}).sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    ),
  ])
}

export function createReader(manifest: Manifest, readText: (path: string) => Promise<string>) {
  return buildReader(manifest, readText, createDimensionInspector)
}

/** Use the applicable Dimension Context for a semantic entity request. */
export function factContext(
  reader: Pick<ReturnType<typeof createReader>, "context">,
  id: string,
  requested: Context = {},
): Context {
  if (id.includes("@")) return requested
  const subject = /^(?:document|section):([^#]+)/.exec(id)?.[1] ?? ""
  const boundary = subject.lastIndexOf("/")
  const identity = {
    scope: subject.slice(0, Math.max(0, boundary)),
    id: subject.slice(boundary + 1),
  }
  const { definitions, effective } = reader.context(identity, { requested })
  if (!definitions.some((axis) => axis.when || axis.defaults || axis.valueConditions))
    return requested
  const selection = { ...requested, ...effective }
  for (const { name } of definitions) if (!Object.hasOwn(effective, name)) delete selection[name]
  return selection
}

function buildReader(
  manifest: Manifest,
  readText: (path: string) => Promise<string>,
  inspectDimensions: typeof inspectPinnedDimensions,
) {
  const documents = new Map(manifest.documents.map((document) => [document.key, document]))
  const routes = new Map(manifest.documents.map((document) => [document.route, document]))
  const redirects = new Map(manifest.redirects?.map((redirect) => [redirect.from, redirect.to]))
  const localeKey = localeDimension(manifest.dimensionPolicy)
  let dimensions:
    ReturnType<typeof inspectPinnedDimensions<Manifest["documents"][number]>> | undefined
  const runtime = () => (dimensions ??= inspectDimensions(manifest))
  let directory: ReturnType<typeof indexDirectory<Manifest["documents"][number]>> | undefined
  function automaticView(page: Manifest["documents"][number]): PublishedNavigation {
    directory ??= indexDirectory(manifest.documents)
    const context = page.identity.dimensions
    const labels = localizedTitles(
      manifest.navigationTitles,
      context[localeKey],
      manifest.dimensionPolicy?.defaultLocale,
    )
    function group(node: NavigationNode): NavigationPlacement {
      return {
        id: "scope:" + node.scope,
        title: node.label,
        kind: "group",
        children: [
          ...node.items.map(({ entity, route, title }) => {
            const { key, availability } = routes.get(route)!
            return {
              id: entity,
              title,
              route,
              kind: "document",
              document: key,
              ...(availability && { availability }),
            }
          }),
          ...node.children.map(group),
        ],
      }
    }
    return {
      name: "sidebar",
      context,
      nodes: selectDirectory(directory, page, labels).sections.map(group),
      reads: [],
    }
  }
  const lookup = (identity: Identity) => documents.get(documentKey(identity)) ?? null
  function projection(identity: Identity, requested?: Context) {
    if (requested === undefined) return lookup(identity)
    const { document, effective, reasons } = runtime().inspect(identity, {
      requested,
      edition: identity.dimensions,
    })
    if (
      !document ||
      reasons.some(
        ({ key, reason }) =>
          reason === "value" &&
          Object.hasOwn(requested, key) &&
          (Object.hasOwn(document.contextDefaults ?? {}, key) ||
            document.contextVariants?.some(({ context }) => Object.hasOwn(context, key))),
      )
    )
      return null
    const alternate = selectContextProjection(
      document.contextVariants ?? [],
      effective,
      document.contextDefaults,
    )
    if (alternate) return { ...document, ...alternate }
    return document
  }
  const resolveCompatible = (identity: Identity) =>
    resolveDocumentContext(runtime().registry.editions(identity), identity.dimensions ?? {})
  type Page = Manifest["documents"][number]
  type Explanation = Pick<
    DimensionInspection<Page>,
    "status" | "requested" | "effective" | "resolved" | "reasons"
  >
  function resolveEdition(identity: Identity): Resolution<Page> & { resolution?: Explanation } {
    if (!manifest.dimensionDeclarations?.length && !manifest.dimensionPolicy)
      return resolveCompatible(identity)
    const state = runtime().inspect(identity, { requested: identity.dimensions })
    const { status, requested, effective, resolved, reasons } = state
    const resolution = { status, requested, effective, resolved, reasons }
    if (state.document) return { status: "exact", value: state.document, resolution }
    if (status === "ambiguous") return { status, candidates: [...state.candidates!], resolution }
    if (status === "not-found") return { status, resolution }
    return {
      status: "unsupported-context",
      available: state.availability.map((page) => page.dimensions),
      resolution,
    }
  }
  function resolve(identity: Identity): Resolution<Manifest["documents"][number]> {
    const exact = lookup(identity)
    if (exact) return { status: "exact", value: exact }
    const available = runtime().registry.editions(identity)
    return available.length
      ? {
          status: "unsupported-context",
          available: available.map((item) => item.identity.dimensions),
        }
      : { status: "not-found" }
  }
  return {
    lookup,
    /** Select a portable projection for an explicit reading Context, or open an exact edition. */
    projection,
    resolveCompatible,
    resolveEdition,
    resolve,
    context(identity: Identity, request: DimensionRequest = {}) {
      return runtime().inspect(identity, request)
    },
    navigation(identity: Identity, view?: string, placement?: string, requested?: Context) {
      const page = lookup(identity)
      if (!page) return null
      const name = view ?? page.presentation?.sidebar ?? "sidebar"
      if (name === false) return
      const model =
        selectNavigationView(manifest.navigationViews ?? [], name, page.identity.dimensions) ??
        (name === "sidebar" ? automaticView(page) : undefined)
      if (!model) return
      const selected = filterNavigationView(
        model,
        runtime().inspect(identity, { edition: page.identity.dimensions, requested }).effective,
        (node) => {
          const target = node.route && routes.get(node.route.split("#")[0]!)
          return !target || runtime().includesEdition(target, requested ?? page.identity.dimensions)
        },
      )
      return { view: selected, ...navigationPath(selected, page.key, placement) }
    },
    outline(identity: Identity, view?: OutlineProjection | string, requested?: Context) {
      const page = projection(identity, requested)
      if (!page) return null
      const policies = manifest.outlineViews
      if (typeof view === "string") {
        const named =
          view === "compact" || view === "full"
            ? outlineViews[view]
            : policies && Object.hasOwn(policies, view)
              ? policies[view]
              : undefined
        return named ? publishedOutline(page, named) : null
      }
      return publishedOutline(
        page,
        view ??
          (page.outlineView === undefined ? manifest.outlineView : page.outlineView) ??
          undefined,
      )
    },
    /** Resolve an HTTP pathname using the publication's canonical routes and declared aliases. */
    route(pathname: string) {
      const prefix = manifest.basePath ?? ""
      if (prefix && pathname === prefix) return { status: "redirect" as const, to: prefix + "/" }
      if (!pathname.startsWith(prefix + "/")) return { status: "not-found" as const }
      const local = pathname.slice(prefix.length)
      const path = local.endsWith("/") ? local : local + "/"
      const document = routes.get(path)
      if (document)
        return local === path
          ? { status: "document" as const, document }
          : { status: "redirect" as const, to: prefix + path }
      const to = redirects.get(path)
      if (to === undefined) return { status: "not-found" as const }
      return { status: "redirect" as const, to: to.startsWith("/") ? prefix + to : to }
    },
    /**
     * Read a document edition, section or rendered anchor. A heading reads its subsection and an independent
     * semantic anchor reads its projected block.
     */
    async read(
      identity: Identity,
      sectionId?: string,
      headingId?: string,
      requested?: Context,
    ): Promise<PublishedMarkdownRead | null> {
      const document = projection(identity, requested)
      const target =
        sectionId === undefined
          ? document
          : document?.sections.find((section) => section.id === sectionId)
      if (!target) return null
      if (headingId === undefined || ("id" in target && headingId === target.id))
        return { ...target, markdown: await readText(target.markdown) }
      if (!("id" in target)) return null
      const semantic = target.outline?.find((item) => item.position && item.anchor === headingId)
      const semanticRange = semantic && target.outlineRanges?.[semantic.anchor]
      const index = target.headings?.findIndex((heading) => heading.id === headingId) ?? -1
      if (index === -1 && !semanticRange) return null
      const heading =
        index === -1
          ? { id: semantic!.anchor, text: semantic!.text!, depth: semantic!.position!.level }
          : target.headings![index]!
      const chunk = target.headingFiles?.[index]
      if (chunk) return { ...target, heading, markdown: await readText(chunk) }
      if (!semanticRange && !target.headingRanges)
        throw new DocsError(
          "DOCS_HEADING_INDEX_MISSING",
          "Rebuild the publication to index headings.",
          { source: target.markdown },
        )
      const markdown = await readText(target.markdown)
      const range = semanticRange ?? target.headingRanges?.[index]
      if (
        !range ||
        !Number.isSafeInteger(range[0]) ||
        !Number.isSafeInteger(range[1]) ||
        range[0] < 0 ||
        range[0] >= range[1] ||
        range[1] > markdown.length
      )
        return null
      const text = markdown.slice(range[0], range[1]).trim() + "\n"
      return { ...target, heading, markdown: text }
    },
  }
}

export interface PublicationHost {
  readBytes(path: string): Promise<Uint8Array>
  sha256(bytes: Uint8Array): string | Promise<string>
}
async function pinnedArtifacts(inventoryRevision: string, host: PublicationHost) {
  const invalid = (source: string, message: string) =>
    new DocsError("DOCS_ARTIFACT_INTEGRITY", message, { source })
  const bytes = await host.readBytes("artifacts.json")
  if ((await host.sha256(bytes)) !== inventoryRevision)
    throw invalid("artifacts.json", "Inventory revision differs from the expected SHA-256.")
  const inventory = decodeArtifactInventory(bytes)
  function artifact(path: string) {
    if (!Object.hasOwn(inventory.files, path))
      throw invalid(path, "Artifact is absent from the pinned publication.")
    return { ...inventory.files[path]! }
  }
  async function readBytes(path: string) {
    const expected = artifact(path)
    const content = await host.readBytes(path)
    if (content.byteLength !== expected.bytes || (await host.sha256(content)) !== expected.sha256)
      throw invalid(path, "Artifact bytes differ from the pinned publication.")
    return content
  }
  return {
    files: inventory.files,
    inventoryBytes: bytes,
    buildRevision: inventory.buildRevision,
    readBytes,
    artifact,
  }
}

/** Yield the manifest, the remaining verified files, then the exact inventory bytes as a receipt for the complete copy. */
export async function* readPublicationArtifacts(inventoryRevision: string, host: PublicationHost) {
  const artifacts = await pinnedArtifacts(inventoryRevision, host)
  const manifest = await artifacts.readBytes("manifest.json")
  pinnedManifest(manifest, artifacts.buildRevision)
  yield { path: "manifest.json", bytes: manifest }
  for (const path of Object.keys(artifacts.files)) {
    if (path !== "manifest.json") yield { path, bytes: await artifacts.readBytes(path) }
  }
  yield { path: "artifacts.json", bytes: artifacts.inventoryBytes }
}

const decodeText = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes)

function pinnedManifest(bytes: Uint8Array, buildRevision: string): Manifest {
  const manifest = JSON.parse(decodeText(bytes))
  if (manifest?.buildRevision !== buildRevision)
    throw new DocsError(
      "DOCS_ARTIFACT_INTEGRITY",
      "Manifest and inventory name different builds.",
      { source: "manifest.json" },
    )
  return manifest
}

/** Open a publication by its externally retained SHA-256, verifying only the files a caller reads. */
export async function openPinnedReader(inventoryRevision: string, host: PublicationHost) {
  const { readBytes, buildRevision, artifact, files } = await pinnedArtifacts(
    inventoryRevision,
    host,
  )
  const pendingText = new Map<string, Promise<string>>()
  function readText(path: string) {
    const pending = pendingText.get(path)
    if (pending) return pending
    const read = readBytes(path)
      .then(decodeText)
      .finally(() => pendingText.delete(path))
    pendingText.set(path, read)
    return read
  }
  const manifest = pinnedManifest(await readBytes("manifest.json"), buildRevision)
  const catalog: PublicationProjectionCatalog | undefined = manifest.projections
  if (catalog) {
    const invalid = () =>
      new DocsError(
        "DOCS_ARTIFACT_INTEGRITY",
        "Projection catalog refers to unavailable capabilities or files.",
        { source: "manifest.json" },
      )
    if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.targets)) throw invalid()
    const targets = new Set<string>()
    for (const entry of catalog.targets) {
      if (
        !entry ||
        typeof entry.target !== "string" ||
        targets.has(entry.target) ||
        !Array.isArray(entry.requiredManifestFields)
      )
        throw invalid()
      targets.add(entry.target)
      for (const field of entry.requiredManifestFields)
        if (typeof field !== "string" || !Object.hasOwn(manifest, field)) throw invalid()
    }
    if (targets.has("search") && (!manifest.search || !Object.hasOwn(files, manifest.search.path)))
      throw invalid()
    if (catalog.deliveries !== undefined && !Array.isArray(catalog.deliveries)) throw invalid()
    for (const delivery of catalog.deliveries ?? []) {
      if (
        !delivery ||
        typeof delivery.id !== "string" ||
        typeof delivery.version !== "string" ||
        !Array.isArray(delivery.files)
      )
        throw invalid()
      for (const path of delivery.files)
        if (
          typeof path !== "string" ||
          !path.startsWith("delivery/" + delivery.id + "/") ||
          !Object.hasOwn(files, path)
        )
          throw invalid()
      if (delivery.requires !== undefined && !Array.isArray(delivery.requires)) throw invalid()
      for (const target of delivery.requires ?? []) if (!targets.has(target)) throw invalid()
    }
  }
  const reader = buildReader(manifest, readText, inspectPinnedDimensions)
  return {
    buildRevision,
    manifest,
    reader,
    readBytes,
    readText,
    artifact,
    projectionCatalog() {
      return {
        buildRevision,
        inventoryRevision,
        catalog: catalog ? structuredClone(catalog) : null,
      }
    },
    /** Discover the emitted projections of an exact edition from the verified inventory. */
    documentProjections(identity: Identity) {
      const document = reader.lookup(identity)
      if (!document) return null
      const candidates: { target: ProjectionLoss["target"]; path: string; href?: string }[] = [
        {
          target: "web",
          path: document.route.slice(1) + "index.html",
          href: (manifest.basePath ?? "") + document.route,
        },
        { target: "markdown", path: document.markdown },
      ]
      const targets = candidates
        .filter((item) => Object.hasOwn(files, item.path))
        .map((item) => ({
          ...item,
          ...artifact(item.path),
          losses: (document.losses ?? [])
            .filter((loss) => loss.target === item.target)
            .map((loss) => ({ ...loss })),
        }))
      return {
        identity: document.identity,
        buildRevision,
        inventoryRevision,
        provenance: document.provenance,
        targets,
      }
    },
  }
}
