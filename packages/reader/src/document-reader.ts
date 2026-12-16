import { documentApplies, selectContextProjection, type Condition } from "./condition.js"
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
import { artifactIntegrity, decodeArtifactInventory, decodePublicationText } from "./artifacts.js"
import type { SourceRole, SourceReceipt } from "./publication.js"
import {
  type Context,
  type EntityVariant,
  type Resolution,
  type SemanticPointer,
} from "./semantic.js"

import { localizedTitles, type LocalizedText } from "./directory-navigation.js"
import { indexDirectory, selectDirectory } from "./directory-sections.js"
import {
  automaticSidebar,
  navigationPath,
  selectNavigationView,
  filterNavigationView,
  type PublishedNavigation,
} from "./navigation-view.js"
import {
  selectPublishedOutline,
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

/** A document edition and its content projections in a published manifest. */
export type ManifestDocument = {
  key: string
  identity: Identity & { dimensions: Record<string, string> }
  route: string
  title: string
  availability?: Context
  when?: Condition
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
    /** Document presentation items by stable ID, merged from the template, directories and the document. */
    items?: import("./presentation.js").PresentationItems
    rendererProfile?: string
    motion?:
      | false
      | {
          on: readonly ("context" | "template-navigation" | "preview-update")[]
          sections?: readonly string[]
          content?: readonly ("code" | "prose" | "preview")[]
        }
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
  documents: ManifestDocument[]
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

/** Published entry or section metadata with its resolved Markdown and optional heading excerpt. */
export type PublishedMarkdownRead =
  | ManifestDocument
  | ManifestSection
  | (ManifestSection & { heading: NonNullable<ManifestSection["headings"]>[number] })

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
function factDocument(id: string): Identity | undefined {
  const subject = /^(?:document|section):([^#@]+)/.exec(id)?.[1]
  if (!subject) return
  const boundary = subject.lastIndexOf("/")
  return { scope: subject.slice(0, Math.max(0, boundary)), id: subject.slice(boundary + 1) }
}

export function selectDocumentFact<Value extends Pick<EntityVariant, "variantId" | "context">>(
  reader: Pick<ReturnType<typeof buildReader>, "context" | "lookup">,
  result: Resolution<Value>,
  requested: Context,
): Resolution<Value> {
  if (result.status !== "exact") return result
  const identity = factDocument(result.value.variantId)
  if (!identity) return result
  const selection = { ...requested, ...result.value.context }
  const axes = reader.context(identity, { requested: selection }).definitions
  const dimensions = Object.fromEntries(
    axes.flatMap(({ name, kind }) =>
      kind === "edition" && Object.hasOwn(result.value.context, name)
        ? [[name, result.value.context[name]!]]
        : [],
    ),
  )
  const page = reader.lookup({ ...identity, dimensions })
  if (
    !page?.when ||
    reader.context(identity, { requested: selection, edition: dimensions }).document
  )
    return result
  return { status: "unsupported-context", available: [dimensions] }
}

export function factContext(
  reader: Pick<ReturnType<typeof createReader>, "context">,
  id: string,
  requested: Context = {},
): Context {
  if (id.includes("@")) return requested
  const identity = factDocument(id)
  if (!identity) return requested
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
  let dimensions: ReturnType<typeof inspectPinnedDimensions<ManifestDocument>> | undefined
  const runtime = () => (dimensions ??= inspectDimensions(manifest))
  let directory: ReturnType<typeof indexDirectory<ManifestDocument>> | undefined
  function automaticView(page: ManifestDocument, reading: Context) {
    directory ??= indexDirectory(manifest.documents)
    const context = page.identity.dimensions
    const labels = localizedTitles(
      manifest.navigationTitles,
      context[localeKey],
      manifest.dimensionPolicy?.defaultLocale,
    )
    const sections = selectDirectory(
      directory,
      page,
      labels,
      undefined,
      (target) => documentApplies(target, reading) && runtime().includesEdition(target, reading),
    ).sections
    return automaticSidebar(sections, context, routes)
  }

  const selections = new WeakMap<ManifestDocument, ManifestDocument>()
  function project(document: ManifestDocument, effective: Context) {
    if (documents.get(document.key) !== document) return null
    const alternate =
      document.contextVariants &&
      selectContextProjection(document.contextVariants, effective, document.contextDefaults)
    if (!alternate) return document
    const selected = { ...document, ...alternate }
    selections.set(selected, { ...selected })
    return selected
  }
  const lookup = (identity: Identity) => documents.get(documentKey(identity)) ?? null
  function projection(identity: Identity, requested?: Context) {
    if (requested === undefined) {
      const exact = lookup(identity)
      if (!exact?.when) return exact
      requested = {}
    }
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
    return project(document, effective)
  }
  const resolveCompatible = (identity: Identity) =>
    resolveDocumentContext(runtime().registry.editions(identity), identity.dimensions ?? {})
  type Explanation = Pick<
    DimensionInspection<ManifestDocument>,
    "status" | "requested" | "effective" | "resolved" | "reasons"
  >
  function resolveEdition(
    identity: Identity,
  ): Resolution<ManifestDocument> & { resolution?: Explanation } {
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
  function resolve(identity: Identity): Resolution<ManifestDocument> {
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
  /** Read an issued projection without reselecting its edition or context. */
  function read(
    page: ManifestDocument,
    sectionId?: string,
    headingId?: string,
  ): Promise<PublishedMarkdownRead | null>
  function read(
    identity: Identity,
    sectionId?: string,
    headingId?: string,
    requested?: Context,
  ): Promise<PublishedMarkdownRead | null>
  async function read(
    input: Identity | ManifestDocument,
    sectionId?: string,
    headingId?: string,
    requested?: Context,
  ): Promise<PublishedMarkdownRead | null> {
    const document =
      "key" in input
        ? (selections.get(input) ?? (documents.get(input.key) === input ? input : null))
        : projection(input, requested)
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
      const reading = runtime().inspect(identity, {
        edition: page.identity.dimensions,
        requested,
      }).effective
      const model = selectNavigationView(
        manifest.navigationViews ?? [],
        name,
        page.identity.dimensions,
      )
      const selected = model
        ? filterNavigationView(model, reading, (node) => {
            const target = node.route && routes.get(node.route.split("#")[0]!)
            return !target || runtime().includesEdition(target, reading)
          })
        : name === "sidebar"
          ? automaticView(page, reading)
          : undefined
      return selected && { view: selected, ...navigationPath(selected, page.key, placement) }
    },
    outline(identity: Identity, view?: OutlineProjection | string, requested?: Context) {
      const page = projection(identity, requested)
      if (!page) return null
      return selectPublishedOutline(page, manifest, view)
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
    project,
    read,
  }
}

export interface PublicationHost {
  readBytes(path: string): Promise<Uint8Array>
  sha256(bytes: Uint8Array): string | Promise<string>
}
async function pinnedArtifacts(inventoryRevision: string, host: PublicationHost) {
  const bytes = await host.readBytes("artifacts.json")
  if ((await host.sha256(bytes)) !== inventoryRevision)
    throw artifactIntegrity("Inventory revision differs.")
  const inventory = decodeArtifactInventory(bytes)
  function artifact(path: string) {
    if (!Object.hasOwn(inventory.files, path))
      throw artifactIntegrity("Artifact missing from inventory.", path)
    return { ...inventory.files[path]! }
  }
  async function readBytes(path: string) {
    const expected = artifact(path)
    const content = await host.readBytes(path)
    if (content.byteLength !== expected.bytes || (await host.sha256(content)) !== expected.sha256)
      throw artifactIntegrity("Artifact size or checksum mismatch.", path)
    return content
  }
  return { inventory, bytes, readBytes, artifact }
}

/** Yield the manifest, the remaining verified files, then the exact inventory bytes as a receipt for the complete copy. */
export async function* readPublicationArtifacts(inventoryRevision: string, host: PublicationHost) {
  const artifacts = await pinnedArtifacts(inventoryRevision, host)
  const manifest = await artifacts.readBytes("manifest.json")
  pinnedManifest(manifest, artifacts.inventory.buildRevision)
  yield { path: "manifest.json", bytes: manifest }
  for (const path of Object.keys(artifacts.inventory.files)) {
    if (path !== "manifest.json") yield { path, bytes: await artifacts.readBytes(path) }
  }
  yield { path: "artifacts.json", bytes: artifacts.bytes }
}

function pinnedManifest(bytes: Uint8Array, buildRevision: string): Manifest {
  const manifest = JSON.parse(decodePublicationText(bytes)) as Manifest | null
  if (manifest?.buildRevision !== buildRevision)
    throw artifactIntegrity("Manifest build revision mismatch.", "manifest.json")
  return manifest!
}

/** Open a publication by its externally retained SHA-256, verifying only the files a caller reads. */
export async function openPinnedReader(inventoryRevision: string, host: PublicationHost) {
  const { readBytes, artifact, inventory } = await pinnedArtifacts(inventoryRevision, host)
  const { buildRevision, files } = inventory
  const hasFile = (path: string) => Object.hasOwn(files, path)
  const pendingText = new Map<string, Promise<string>>()
  function readText(path: string) {
    const pending = pendingText.get(path)
    if (pending) return pending
    const read = readBytes(path)
      .then(decodePublicationText)
      .finally(() => pendingText.delete(path))
    pendingText.set(path, read)
    return read
  }
  const manifest = pinnedManifest(await readBytes("manifest.json"), buildRevision)
  const catalog: PublicationProjectionCatalog | undefined = manifest.projections
  if (catalog) {
    const invalid = () =>
      artifactIntegrity("Invalid publication projection catalog.", "manifest.json")
    const { schemaVersion, targets: entries, deliveries = [] } = catalog
    if (schemaVersion !== 1 || !Array.isArray(entries) || !Array.isArray(deliveries))
      throw invalid()
    const targets = new Set<string>()
    for (const entry of entries) {
      if (
        !entry ||
        typeof entry.target !== "string" ||
        targets.has(entry.target) ||
        !Array.isArray(entry.requiredManifestFields)
      )
        throw invalid()
      targets.add(entry.target)
      if (
        entry.requiredManifestFields.some(
          (field: unknown) => typeof field !== "string" || !Object.hasOwn(manifest, field),
        )
      )
        throw invalid()
    }
    if (targets.has("search") && (!manifest.search || !hasFile(manifest.search.path)))
      throw invalid()
    for (const delivery of deliveries as NonNullable<PublicationProjectionCatalog["deliveries"]>) {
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
          !hasFile(path)
        )
          throw invalid()
      const { requires = [] } = delivery
      if (!Array.isArray(requires)) throw invalid()
      for (const target of requires) if (!targets.has(target)) throw invalid()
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
      const targets = candidates.flatMap((item) =>
        hasFile(item.path)
          ? [
              {
                ...item,
                ...artifact(item.path),
                losses:
                  document.losses
                    ?.filter((loss) => loss.target === item.target)
                    .map((loss) => ({ ...loss })) ?? [],
              },
            ]
          : [],
      )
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
