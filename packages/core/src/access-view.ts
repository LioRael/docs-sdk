import {
  all,
  any,
  not,
  dimensionValueIds,
  trimNavigationSeparators,
  type Condition,
  type ConditionMatch,
} from "@docs-sdk-dev/reader"
import { createLocaleResolver } from "./locale-editions.js"
import { localeDimension } from "@docs-sdk-dev/reader"
import {
  canonicalJson,
  contextKey,
  documentEntityId,
  sectionEntityId,
  variantId,
  type Context,
  type EntityInput,
  type RelationContribution,
} from "./semantic.js"
import { DocsError, type Document } from "./model.js"
import { metadataImageReferences } from "./metadata-authoring.js"
import { pageAnchors, type Redirect } from "./outputs.js"
import {
  createAccessSession,
  isAccessPrefetch,
  validateAccessRules,
  type AccessAccount,
  type AccessDefinition,
  type AccessResource,
  type AccessRules,
} from "./access.js"
import type {
  Dimension,
  DimensionDeclaration,
  DimensionDefinitions,
  NavigationPlacement,
  PublishedNavigation,
  PreferenceChoices,
} from "@docs-sdk-dev/reader"
import type { EditionPolicy } from "./editions.js"
import type { LocalizedText } from "./navigation.js"
import {
  publishedDimensionValueIds,
  type DerivedDimensionValues,
  type DimensionValueResources,
} from "./dimension-values.js"
import type { RelationDefinition } from "./extensions.js"

type Gate = { resource: AccessResource; rules: AccessRules }
type Node = { gates?: Gate[]; needs?: string[]; unavailable?: true }
type Fact = { node: string; entity: EntityInput; document?: number }
type Target = { node: string; context: Context; children?: string[] }
type Anchor = Target & { children: string[] }
export interface AccessViewPlan {
  nodes: Record<string, Node>
  privateSources: string[]
  protectedNativeModules?: string[]
  privateAssets: string[]
  privateMetadataAssets?: string[]
  dynamicRoutes: string[]
  siteRestricted: boolean
  facts: Fact[]
  assets: Record<string, string>
  actions: Record<string, (string | null)[]>
  redirects: { value: Redirect; node: string }[]
  relations: readonly RelationContribution[]
  navigationViews?: PublishedNavigation[]
  navigationTitles?: Readonly<Record<string, LocalizedText>>
  dimensionDeclarations?: readonly DimensionDeclaration[]
  derivedDimensionSources?: Readonly<Record<string, DerivedDimensionValues>>
  /** Compatibility for sealed server publications that stored only navigation selectors. */
  derivedDimensionViews?: Readonly<Record<string, { view: string; role: string }>>
  editions?: EditionPolicy
  relationTypes?: readonly RelationDefinition[]
}

export interface AccessView {
  documents: Document[]
  entities: EntityInput[]
  relations: RelationContribution[]
  redirects: Redirect[]
  navigationViews?: PublishedNavigation[]
  navigationTitles?: Readonly<Record<string, LocalizedText>>
  dimensionDeclarations?: DimensionDeclaration[]
  editions?: EditionPolicy
  relationTypes?: readonly RelationDefinition[]
  siteAllowed: boolean
  account?: AccessAccount
  allowsAsset(path: string): boolean
}

interface PlanOptions {
  access?: AccessDefinition
  enabled?: boolean
  site?: AccessRules
  publication?: AccessRules
  assets?: ReadonlyMap<string, AccessRules>
  assetAliases?: readonly (readonly string[])[]
  metadataAssets?: ReadonlyMap<string, readonly string[]>
  metadataOnlyAssets?: ReadonlySet<string>
  url?: string
  entities?: readonly EntityInput[]
  privateFacts?: readonly EntityInput[]
  relations?: readonly RelationContribution[]
  relationTypes?: readonly RelationDefinition[]
  redirects?: readonly Redirect[]
}

const site = "site"
const publication = "publication"
const docNode = (document: number) => "d:" + document
const sectionNode = (document: number, section: number) => docNode(document) + "/" + section
const blockNode = (document: number, section: number, block: number) =>
  sectionNode(document, section) + "/" + block
const assetNode = (path: string) => "asset:" + path
const nativeNode = (path: string) => "native:" + path
const origin = "https://docs.invalid"
const normalRoute = (path: string) => (path.endsWith("/") ? path : path + "/")

function localUrl(href: string, route: string, site?: URL) {
  const url = URL.parse(href, origin + route)
  if (!url || /%(?:2f|5c)/i.test(url.pathname)) return
  let path = url.pathname
  if (url.origin !== origin) {
    if (!site || site.origin !== url.origin) return
    const base = site.pathname.replace(/\/$/, "")
    if (base && path !== base && !path.startsWith(base + "/")) return
    path = path.slice(base.length) || "/"
  }
  try {
    return { path: decodeURIComponent(path), hash: decodeURIComponent(url.hash.slice(1)) }
  } catch {
    return undefined
  }
}

function walkDenied(nodes: Record<string, Node>, initial: Iterable<string>) {
  const callers = new Map<string, string[]>()
  for (const [id, node] of Object.entries(nodes))
    for (const dependency of node.needs ?? []) {
      const waiting = callers.get(dependency) ?? []
      waiting.push(id)
      callers.set(dependency, waiting)
    }
  const denied = new Set(initial)
  for (const id of denied) for (const caller of callers.get(id) ?? []) denied.add(caller)
  return denied
}

/** Keep primary document indices stable in sealed publications. Each reading projection gets its own gates. */
function accessProjections(documents: readonly Document[]) {
  const copies = [...documents]
  const variantPositions = new Map<number, { context: Context; position: number }[]>()
  const primary = new Map<number, number>()
  const choices = new Map<number, Context>()
  for (const [position, document] of documents.entries()) {
    if (!document.contextVariants?.length) continue
    choices.set(position, { ...document.contextDefaults })
    variantPositions.set(
      position,
      document.contextVariants.map(({ context, document: variant }) => {
        const index = copies.length
        copies.push(variant)
        primary.set(index, position)
        choices.set(index, context)
        return { context, position: index }
      }),
    )
  }
  const owner = (index: number) => primary.get(index) ?? index
  const contextFor = (index: number) =>
    choices.has(index)
      ? {
          ...copies[index]!.identity.dimensions,
          ...copies[index]!.availability,
          ...choices.get(index),
        }
      : copies[index]!.identity.dimensions
  return { copies, variantPositions, owner, contextFor, choices }
}

/** Prepare the dependency boundary of an existing compiled publication. The plan belongs in trusted server storage. */
export function planAccessView(
  primaryDocuments: readonly Document[],
  options: PlanOptions,
): AccessViewPlan | undefined {
  const {
    access,
    site: siteRules = [],
    publication: publicationRules = [],
    assets = new Map<string, AccessRules>(),
    redirects = [],
    entities = [],
    privateFacts = [],
    relations = [],
    relationTypes,
  } = options
  function restricted(document: Document) {
    return (
      document.access?.length ||
      document.accessOrigins?.length ||
      document.entities?.some((entity) => entity.access?.length) ||
      document.sections.some(
        (section) =>
          section.access?.length || section.artifacts.some((artifact) => artifact.access?.length),
      )
    )
  }
  if (
    !options.enabled &&
    !siteRules.length &&
    !publicationRules.length &&
    ![...assets.values()].some((rules) => rules.length) &&
    !entities.some((entity) => entity.access?.length) &&
    !privateFacts.some((entity) => entity.access?.length) &&
    !primaryDocuments.some(
      (document) =>
        restricted(document) ||
        document.contextVariants?.some((variant) => restricted(variant.document)),
    )
  )
    return

  const {
    copies: documents,
    variantPositions,
    owner,
    contextFor,
    choices,
  } = accessProjections(primaryDocuments)

  const nodes = Object.create(null) as Record<string, Node>
  function node(id: string, gates: Gate[], needs: string[] = [], source?: string) {
    for (const { rules } of gates) validateAccessRules(rules, access, source)
    nodes[id] = { ...(gates.length && { gates }), ...(needs.length && { needs }) }
  }
  function gate(resource: AccessResource, rules?: AccessRules): Gate[] {
    return rules?.length ? [{ resource, rules }] : []
  }
  function depend(id: string, dependencies: Iterable<string>) {
    const distinct = new Set(nodes[id]!.needs)
    for (const dependency of dependencies) if (dependency !== id) distinct.add(dependency)
    if (distinct.size) nodes[id]!.needs = [...distinct]
  }

  node(site, gate({ kind: "site" }, siteRules), [], "site.access")
  node(publication, gate({ kind: "publication" }, publicationRules), [site], "publication.access")

  const named = new Map<string, Anchor[]>()
  const paths = new Map<string, Map<number, Anchor>>()
  const pageNodes = new Map<number, Anchor>()
  function placePath(path: string, position: number, anchor: Anchor) {
    const projections = paths.get(path) ?? new Map()
    projections.set(position, anchor)
    paths.set(path, projections)
  }
  function name(id: string, anchor: Anchor) {
    const matches = named.get(id) ?? []
    matches.push(anchor)
    named.set(id, matches)
  }
  type SourceOwner = { document: number; node: string; privateSource: boolean }
  const owners = new Map<string, SourceOwner[]>()
  function own(source: string, owner: SourceOwner) {
    const previous = owners.get(source) ?? []
    previous.push(owner)
    owners.set(source, previous)
  }
  const facts: Fact[] = []
  const factIDs = new Map<string, Target[]>()
  const factSources = new Map<string, string[]>()
  function fact(entity: EntityInput, document?: number, unavailable = false) {
    const id = "fact:" + facts.length
    const { id: name, provenance, context = {} } = entity
    const dependencies = [document === undefined ? publication : docNode(document)]
    const source = provenance[0]?.source
    node(id, gate({ kind: "fact", id: name, context }, entity.access), dependencies, source)
    if (unavailable) nodes[id]!.unavailable = true
    facts.push({ node: id, entity, document })
    factIDs.set(name, [...(factIDs.get(name) ?? []), { node: id, context }])
    if (entity.access?.length)
      for (const { source } of provenance)
        factSources.set(source, [...(factSources.get(source) ?? []), id])
    return id
  }

  const documentRules = new Map<string, Gate[]>()
  for (const document of primaryDocuments) {
    const inherited =
      document.accessOrigins?.filter((item) => item.resource.kind === "document") ?? []
    if (!inherited.length) continue
    const name = documentEntityId(document.identity)
    documentRules.set(name, [...(documentRules.get(name) ?? []), ...inherited])
  }
  documents.forEach((document, index) => {
    const { identity, route } = document
    const id = docNode(index)
    const primary = owner(index)
    const context = contextFor(index)
    const selection = choices.has(index) ? context : undefined
    const documentName = documentEntityId(identity)
    const documentGate = [
      ...(documentRules.get(documentName) ?? []),
      ...(document.accessOrigins?.filter((item) => item.resource.kind !== "document") ?? []),
      ...gate(
        { kind: "edition", identity, route, ...(selection && { context: selection }) },
        document.access,
      ),
    ]
    node(
      id,
      documentGate,
      [primary === index ? publication : docNode(primary)],
      document.provenance[0]?.source,
    )
    const anchor: Anchor = { node: id, context, children: [] }
    pageNodes.set(index, anchor)
    if (primary === index) placePath(route, index, anchor)
    name(documentName, anchor)
    if (documentGate.length || siteRules.length || publicationRules.length) {
      // Shared template definitions can contain deliberately public sections. Entry provenance identifies this edition.
      for (const item of document.provenance.filter(
        (item) => !item.layer || item.layer === "entry",
      ))
        own(item.source, { document: primary, node: id, privateSource: true })
    }
    document.sections.forEach((section, position) => {
      const sectionId = sectionNode(index, position)
      node(
        sectionId,
        gate(
          {
            kind: "section",
            identity,
            route,
            section: section.id,
            ...(selection && { context: selection }),
          },
          section.access,
        ),
        [id],
        document.provenance[0]?.source,
      )
      const sectionAnchor: Anchor = { node: sectionId, context, children: [] }
      anchor.children.push(sectionId)
      placePath(route + "#" + section.id, index, sectionAnchor)
      name(sectionEntityId(identity, section.id), sectionAnchor)
      section.artifacts.forEach((artifact, block) => {
        const blockId = blockNode(index, position, block)
        node(
          blockId,
          gate(
            {
              kind: "block",
              identity,
              route,
              section: section.id,
              block: artifact.blockId,
              ...(selection && { context: selection }),
            },
            artifact.access,
          ),
          [sectionId],
          artifact.provenance[0]?.source,
        )
        anchor.children.push(blockId)
        sectionAnchor.children.push(blockId)
        for (const key of [
          ...(artifact.anchors ?? []),
          ...(artifact.headings?.map((item) => item.id) ?? []),
        ])
          placePath(route + "#" + key, index, { node: blockId, context, children: [] })
        if (section.access?.length || artifact.access?.length) {
          for (const [i, item] of artifact.provenance.entries())
            own(item.source, { document: primary, node: blockId, privateSource: i === 0 })
        }
      })
    })
    for (const entity of primary === index ? (document.entities ?? []) : []) {
      const key = fact(entity, index)
      // A native fragment fact contains the original tree, including blocks suppressed from the rendered document.
      if (entity.id === "fragment:" + identity.scope + "/" + identity.id)
        depend(key, anchor.children)
    }
  })
  for (const { document: index, entity, node: id } of facts) {
    if (index === undefined) continue
    const identity = primaryDocuments[index]!.identity
    if (entity.id !== "fragment:" + identity.scope + "/" + identity.id) continue
    depend(
      id,
      (variantPositions.get(index) ?? []).flatMap(
        ({ position }) => pageNodes.get(position)!.children,
      ),
    )
  }
  for (const entity of entities) fact(entity)
  const exportedVariants = new Set(
    facts.map(({ entity }) => canonicalJson([entity.id, entity.context ?? {}])),
  )
  for (const entity of privateFacts) {
    if (entity.access?.length) fact(entity)
    else if (!exportedVariants.has(canonicalJson([entity.id, entity.context ?? {}])))
      fact(entity, undefined, true)
  }

  const assetNodes = Object.create(null) as Record<string, string>
  for (const [path, rules] of assets) {
    const id = assetNode(path)
    assetNodes[path] = id
    node(id, gate({ kind: "asset", path }, rules), [publication], path)
  }
  for (const aliases of options.assetAliases ?? [])
    for (const path of aliases) {
      const id = assetNodes[path]
      if (id)
        depend(
          id,
          aliases.flatMap((alias) => assetNodes[alias] ?? []),
        )
    }

  const aliases = new Map(redirects.map((value) => [value.from, value]))
  const siteUrl = (options.url && URL.parse(options.url)) || undefined
  function pathTargets(path: string, context?: Context) {
    const found = [...(paths.get(path)?.values() ?? [])]
    const exact =
      context && found.filter((anchor) => contextKey(anchor.context) === contextKey(context))
    return (exact?.length ? exact : found).map(({ node }) => node)
  }
  function targets(href: string, route = "/", context?: Context): string[] {
    const url = localUrl(href, route, siteUrl)
    if (!url) return []
    const file = assetNodes[url.path]
    if (file) return [file]
    const page = normalRoute(
      url.path
        .replace(/^\/content(\/.*\/index\.md)$/, "$1")
        .replace(/\/(?:index\.html|index\.md)$/, "/"),
    )
    const sectionMarkdown = /^\/content(.*\/)sections\/(.+)\.md$/.exec(url.path)
    if (sectionMarkdown) return pathTargets(sectionMarkdown[1] + "#" + sectionMarkdown[2], context)
    if (url.hash) {
      const anchors = pathTargets(page + "#" + url.hash, context)
      if (anchors.length) return anchors
    }
    return aliases.has(page) ? ["alias:" + page] : pathTargets(page)
  }
  const plannedRedirects = redirects.map((value) => {
    const id = "alias:" + value.from
    node(id, [], [publication, ...targets(value.to)])
    return { value, node: id }
  })
  const actions = Object.create(null) as AccessViewPlan["actions"]
  for (const [index, document] of documents.entries())
    if (Array.isArray(document.presentation?.actions)) {
      actions[docNode(index)] = document.presentation.actions.map((action, position) => {
        if (!action || typeof action.href !== "string") return null
        const needs = targets(action.href, document.route, contextFor(index))
        if (!needs.length) return null
        const id = docNode(index) + ":action:" + position
        node(id, [], needs)
        return id
      })
    }

  function sources(id: string, list: Iterable<string>, document?: number) {
    for (const source of list) {
      depend(id, [
        ...(owners.get(source) ?? [])
          .filter((owner) => owner.document !== document)
          .map((owner) => owner.node),
        ...(factSources.get(source) ?? []),
      ])
    }
  }
  function derived(
    id: string,
    names: Iterable<string>,
    contexts?: Readonly<Record<string, readonly Context[]>>,
  ) {
    for (const ref of names) {
      const selected =
        contexts && Object.hasOwn(contexts, ref) && new Set(contexts[ref]!.map(contextKey))
      const targets = [...(named.get(ref) ?? []), ...(factIDs.get(ref) ?? [])]
      const exact = selected
        ? targets.filter((target) => selected.has(contextKey(target.context)))
        : targets
      // Unknown or stale receipts cannot remove the older conservative dependency.
      const matches = exact.length ? exact : targets
      depend(
        id,
        matches.flatMap((target) => [target.node, ...(target.children ?? [])]),
      )
    }
  }
  const derivedTypes = new Set<string>([
    "derivedFrom",
    ...(relationTypes?.filter((type) => type.impact === "dependants").map((type) => type.name) ??
      []),
  ])
  for (const { node, entity, document } of facts) {
    sources(
      node,
      entity.provenance.map((item) => item.source),
      document === undefined ? undefined : owner(document),
    )
    derived(
      node,
      entity.relations
        ?.filter((relation) => derivedTypes.has(relation.type) || relation.type === "contains")
        .map((relation) => relation.target) ?? [],
    )
    for (const contribution of factIDs.get(entity.id) ?? [])
      if (contextKey(contribution.context) === contextKey(entity.context))
        depend(node, [contribution.node])
  }
  for (const relation of relations)
    if (derivedTypes.has(relation.type)) {
      const targets = [
        ...(named.get(relation.source) ?? []),
        ...(factIDs.get(relation.source) ?? []),
      ]
      const context = relation.targetContext && { [relation.target]: [relation.targetContext] }
      for (const { node, children, context: edition } of targets)
        if (!relation.sourceContext || contextKey(relation.sourceContext) === contextKey(edition)) {
          for (const child of children ?? [node]) derived(child, [relation.target], context)
        }
    }

  const assetUses = new Map<string, Set<string>>()
  function useAsset(block: string, asset: string) {
    const uses = assetUses.get(asset) ?? new Set<string>()
    uses.add(block)
    assetUses.set(asset, uses)
    depend(block, [asset])
  }
  documents.forEach((document, i) =>
    document.sections.forEach((section, j) => {
      sources(
        sectionNode(i, j),
        section.generation?.inputs.map((input) => input.source) ?? [],
        owner(i),
      )
      section.artifacts.forEach((artifact, k) => {
        const block = blockNode(i, j, k)
        sources(
          block,
          artifact.provenance.map((item) => item.source),
          owner(i),
        )
        derived(block, artifact.derivedFrom ?? [], artifact.dependencyContexts)
        for (const example of [artifact.example, ...(artifact.embeddedExamples ?? [])]) {
          for (const variant of example?.variants ?? (example ? [example] : [])) {
            if (!variant.resource) continue
            const entry = variant.resource.entry.replace(/^\//, "")
            const prefix = "/" + entry.split("/").slice(0, 3).join("/") + "/"
            for (const [path, id] of Object.entries(assetNodes))
              if (path.startsWith(prefix)) useAsset(block, id)
          }
        }
        for (const link of artifact.links ?? []) {
          for (const base of i === 0 && link.image && !link.url.startsWith("/")
            ? [document.route, "/"]
            : [document.route]) {
            for (const dependency of targets(link.url, base, contextFor(i))) {
              if (dependency.startsWith("asset:")) useAsset(block, dependency)
              else depend(block, [dependency])
            }
          }
        }
      })
    }),
  )

  const ownedFacts = new Map<number, string[]>()
  for (const { document, node } of facts)
    if (document !== undefined)
      ownedFacts.set(document, [...(ownedFacts.get(document) ?? []), node])

  const nativeModules = new Set<string>()
  for (const [index, document] of documents.entries()) {
    const module = document.nativeView?.module
    if (!module) continue
    const id = nativeNode(module)
    if (!nativeModules.has(module)) {
      nativeModules.add(module)
      node(id, [], [publication])
    }
    // A native module can render its original authored data. All owners of a shared module must be visible.
    const page = pageNodes.get(index)!
    depend(id, [page.node, ...page.children, ...(ownedFacts.get(index) ?? [])])
    const inputs = new Set([
      module,
      ...document.provenance
        .filter((item) => !item.layer || item.layer === "entry")
        .map((item) => item.source),
    ])
    sources(id, inputs)
    for (const input of inputs) {
      const path = "/" + (input.startsWith("public/") ? input.slice("public/".length) : input)
      const asset = assetNodes[path]
      if (asset) useAsset(id, asset)
    }
  }

  // A linked asset inherits the restrictions of the content that publishes it, including a protected section or block.
  // Repeated use accumulates requirements. Cycles are allowed because a denial propagates to every dependent.
  for (const [asset, uses] of assetUses) depend(asset, uses)
  // Metadata may omit a restricted image without restricting the document that references it.
  for (const [index, document] of documents.entries()) {
    for (const path of options.metadataAssets?.get(document.key) ?? []) {
      const asset = assetNodes[path]
      if (asset) depend(asset, [docNode(index)])
    }
    for (const href of metadataImageReferences(document.metadata)) {
      const source = document.metadataSource
      const route = source?.startsWith("public/") ? "/" + source.slice("public/".length) : undefined
      if (!route && !href.startsWith("/") && !/^https?:\/\//i.test(href)) continue
      const path = localUrl(href, route ?? "/", siteUrl)?.path
      const asset = path && assetNodes[path]
      if (asset) depend(asset, [docNode(index)])
    }
  }
  const denied = walkDenied(
    nodes,
    Object.keys(nodes).filter((key) => nodes[key]!.gates || nodes[key]!.unavailable),
  )
  const privateSources = new Set<string>()
  for (const [source, list] of owners)
    if (list.some((owner) => owner.privateSource)) privateSources.add(source)
  for (const [source, facts] of factSources)
    if (facts.some((id) => denied.has(id))) privateSources.add(source)
  documents.forEach((document, i) =>
    document.sections.forEach((section, j) =>
      section.artifacts.forEach((artifact, k) => {
        if (!denied.has(blockNode(i, j, k))) return
        for (const island of artifact.islands ?? [])
          if (!island.packageModule) privateSources.add(island.module)
        for (const example of [artifact.example, ...(artifact.embeddedExamples ?? [])]) {
          if (!example) continue
          for (const variant of example.variants ?? [example]) {
            privateSources.add(variant.source)
            for (const source of variant.files ?? []) privateSources.add(source)
            if (variant.controls) privateSources.add(variant.controls.source)
          }
        }
      }),
    ),
  )
  const protectedNativeModules = [...nativeModules]
    .filter((module) => denied.has(nativeNode(module)) || privateSources.has(module))
    .sort()
  for (const module of protectedNativeModules) privateSources.add(module)
  const deniedAssets = Object.entries(assetNodes).flatMap(([path, id]) =>
    denied.has(id) ? [path] : [],
  )
  const metadataOnly = (path: string) => options.metadataOnlyAssets?.has(path)
  const privateAssets = deniedAssets.filter((path) => !metadataOnly(path))
  const privateMetadataAssets = deniedAssets.filter(metadataOnly)
  const dynamicRoutes = [
    ...new Set(
      documents.flatMap((document, index) => {
        const page = pageNodes.get(index)!
        const module = document.nativeView?.module
        return (module && privateSources.has(module)) ||
          [page.node, ...page.children].some((key) => denied.has(key))
          ? [document.route]
          : []
      }),
    ),
  ]
  return {
    nodes,
    privateSources: [...privateSources].sort(),
    ...(protectedNativeModules.length && { protectedNativeModules }),
    privateAssets: privateAssets.sort(),
    ...(privateMetadataAssets.length && { privateMetadataAssets: privateMetadataAssets.sort() }),
    dynamicRoutes,
    siteRestricted: siteRules.length > 0 || publicationRules.length > 0,
    facts,
    assets: assetNodes,
    actions,
    redirects: plannedRedirects,
    relations,
    relationTypes,
  }
}

function allowedView(
  plan: AccessViewPlan,
  primaryDocuments: readonly Document[],
  denied: ReadonlySet<string>,
  publicOnly: boolean,
  account?: AccessAccount,
): AccessView {
  const { copies: documents, variantPositions, contextFor } = accessProjections(primaryDocuments)
  const protectedModules = new Set(plan.protectedNativeModules)
  const availableFacts = plan.facts.filter((item) => !denied.has(item.node))
  const factsByDocument = new Map<number, EntityInput[]>()
  const entities: EntityInput[] = []
  const visible = new Map<string, Context[]>()
  function register(id: string, context: Context) {
    const variants = visible.get(id) ?? []
    variants.push(context)
    visible.set(id, variants)
  }
  for (const { entity } of availableFacts) register(entity.id, entity.context ?? {})
  documents.forEach((document, i) => {
    if (denied.has(docNode(i))) return
    register(documentEntityId(document.identity), contextFor(i))
    document.sections.forEach((section, j) => {
      if (
        !denied.has(sectionNode(i, j)) &&
        section.artifacts.some((_, k) => !denied.has(blockNode(i, j, k)))
      )
        register(sectionEntityId(document.identity, section.id), contextFor(i))
    })
  })
  const letsRead = (id: string, context: Context = {}, exact?: Context) =>
    !!visible
      .get(id)
      ?.some((variant) =>
        exact
          ? contextKey(variant) === contextKey(exact)
          : Object.entries(variant).every(
              ([dimension, value]) =>
                !Object.hasOwn(context, dimension) || context[dimension] === value,
            ),
      )
  for (const { entity, document } of availableFacts) {
    const { access: _access, relations, ...data } = entity
    const fact = {
      ...data,
      ...(relations && {
        relations: relations.filter((item) =>
          letsRead(item.target, item.context ?? entity.context, item.targetContext),
        ),
      }),
    }
    if (document === undefined) entities.push(fact)
    else {
      const group = factsByDocument.get(document) ?? []
      group.push(fact)
      factsByDocument.set(document, group)
    }
  }

  let gatedReferences: Set<string> | undefined
  function visibleReference(reference: string, context: Context) {
    if (!gatedReferences) {
      gatedReferences = new Set(plan.facts.map(({ entity }) => entity.id))
      for (const document of documents) {
        gatedReferences.add(documentEntityId(document.identity))
        for (const section of document.sections)
          gatedReferences.add(sectionEntityId(document.identity, section.id))
      }
    }
    return !gatedReferences.has(reference) || letsRead(reference, context)
  }

  const projections = new Map<number, Document>()
  for (const [i, document] of documents.entries()) {
    if (denied.has(docNode(i))) continue
    const {
      access: _access,
      accessOrigins: _origins,
      contextVariants: _variants,
      sections,
      entities: _entities,
      dimensionDeclarations: _axes,
      references,
      derivedFrom: _derivation,
      derivationDimensions: _derivationDimensions,
      derivationOverlay: _derivationOverlay,
      presentation,
      nativeView,
      ...data
    } = document
    const parts = sections.flatMap((section, j) => {
      if (denied.has(sectionNode(i, j))) return []
      const { access: _access, artifacts, generation, ...sectionData } = section
      const allowed = artifacts.flatMap((artifact, k) => {
        if (denied.has(blockNode(i, j, k))) return []
        const { access: _access, derivedFrom, dependencyContexts: _contexts, ...content } = artifact
        return [
          {
            ...content,
            ...(derivedFrom && {
              derivedFrom: derivedFrom.filter((id) => letsRead(id, contextFor(i))),
            }),
          },
        ]
      })
      if (!allowed.length && artifacts.length) return []
      // Generation targets can retain input values even when one projection is redacted.
      return [
        {
          ...sectionData,
          artifacts: allowed,
          ...(generation && allowed.length === artifacts.length && { generation }),
        },
      ]
    })
    if (parts.some((section) => section.artifacts.some((artifact) => artifact.outline?.length))) {
      const visibleAnchors = new Set(pageAnchors({ ...document, sections: parts }))
      for (const section of parts)
        for (const artifact of section.artifacts) {
          if (!artifact.outline) continue
          artifact.outline = artifact.outline.map(({ parent, reference, ...entry }) => ({
            ...entry,
            ...(parent && visibleAnchors.has(parent) && { parent }),
            ...(reference && visibleReference(reference, contextFor(i)) && { reference }),
          }))
        }
    }
    const actions = plan.actions?.[docNode(i)] ?? plan.actions?.[document.key]
    const visiblePresentation =
      actions && presentation?.actions
        ? {
            ...presentation,
            actions: presentation.actions.filter(
              (_, index) => !actions[index] || !denied.has(actions[index]!),
            ),
          }
        : presentation
    const nativeAllowed =
      nativeView &&
      !denied.has(nativeNode(nativeView.module)) &&
      !(publicOnly && protectedModules.has(nativeView.module))
    projections.set(i, {
      ...data,
      ...(nativeAllowed && { nativeView }),
      ...(visiblePresentation && { presentation: visiblePresentation }),
      sections: parts,
      omitted: [],
      ...(factsByDocument.has(i) && { entities: factsByDocument.get(i)! }),
      ...(references && {
        references: references.filter((reference) => letsRead(reference.object, contextFor(i))),
      }),
    })
  }
  const selected = primaryDocuments.flatMap((_, index) => {
    const document = projections.get(index)
    if (!document) return []
    const contextVariants = variantPositions.get(index)?.flatMap(({ context, position }) => {
      const variant = projections.get(position)
      return variant ? [{ context, document: variant }] : []
    })
    return contextVariants?.length ? [{ ...document, contextVariants }] : [document]
  })
  const visibleScopes = new Set(
    selected.flatMap(({ identity }) =>
      identity.scope.split("/").map((_, index, parts) => parts.slice(0, index + 1).join("/")),
    ),
  )
  const navigationTitles =
    plan.navigationTitles &&
    Object.fromEntries(
      Object.entries(plan.navigationTitles).filter(([scope]) => visibleScopes.has(scope)),
    )
  const visibleDocuments = new Map(selected.map((document) => [document.key, document]))
  const visibleContexts = new Set(
    selected.map((document) => contextKey(document.identity.dimensions)),
  )
  const visibleVariants = new Set(
    [...visible].flatMap(([id, contexts]) => contexts.map((context) => variantId(id, context))),
  )
  function placements(nodes: readonly NavigationPlacement[]): NavigationPlacement[] {
    return trimNavigationSeparators(
      nodes.flatMap((node) => {
        if (node.document) {
          const document = visibleDocuments.get(node.document)
          const hash = node.route?.split("#")[1]
          if (!document || (hash && !pageAnchors(document).includes(hash))) return []
        }
        if (!node.children) return [node]
        const children = placements(node.children)
        return children.length ? [{ ...node, children }] : []
      }),
    )
  }
  const navigationViews = plan.navigationViews
    ?.filter((view) => visibleContexts.has(contextKey(view.context)))
    .map((view) => ({
      ...view,
      nodes: placements(view.nodes),
      reads: view.reads.filter((read) => visibleVariants.has(read.variant)),
    }))
  const { dimensionDeclarations, editions } = viewDimensions(plan, selected, {
    navigationViews,
  })
  const dimensionValues = new Map<string, ReadonlySet<string>>()
  for (const declaration of dimensionDeclarations ?? []) {
    if (declaration.owner.kind !== "project") continue
    for (const [name, axis] of Object.entries(declaration.definitions))
      if (axis.values) dimensionValues.set(name, new Set(dimensionValueIds(axis.values)))
  }
  for (const { identity } of selected) {
    for (const name of Object.keys(identity.dimensions)) {
      if (!dimensionValues.has(name))
        dimensionValues.set(
          name,
          new Set(
            selected.flatMap(({ identity }) =>
              Object.hasOwn(identity.dimensions, name) ? [identity.dimensions[name]!] : [],
            ),
          ),
        )
    }
  }
  function safePlacement(node: NavigationPlacement): NavigationPlacement {
    return {
      ...node,
      ...(node.when && { when: restrictCondition(node.when, (name) => dimensionValues.get(name)) }),
      ...(node.children && { children: node.children.map(safePlacement) }),
    }
  }
  return {
    documents: selected,
    entities,
    relations: plan.relations.filter(
      (relation) =>
        letsRead(relation.source, undefined, relation.sourceContext) &&
        letsRead(
          relation.target,
          relation.context ?? relation.sourceContext,
          relation.targetContext,
        ),
    ),
    redirects: plan.redirects.flatMap((item) => (denied.has(item.node) ? [] : [item.value])),
    navigationViews: navigationViews?.map((view) => ({
      ...view,
      nodes: view.nodes.map(safePlacement),
    })),
    navigationTitles,
    dimensionDeclarations,
    editions,
    relationTypes: plan.relationTypes,
    siteAllowed: !denied.has(site) && !denied.has(publication),
    ...(account && { account }),
    allowsAsset: (path) => Object.hasOwn(plan.assets, path) && !denied.has(plan.assets[path]!),
  }
}

function restrictCondition(
  condition: Condition,
  values: (name: string) => ReadonlySet<string> | undefined,
): Condition {
  if (Array.isArray(condition)) {
    const [operator, ...items] = condition as Exclude<Condition, ConditionMatch>
    if (operator === "not") return not(restrictCondition(items[0]!, values))
    const children = items.map((item) => restrictCondition(item, values))
    return operator === "all" ? all(...children) : any(...children)
  }
  const visible: Record<string, string | readonly string[] | null> = {}
  Object.setPrototypeOf(visible, null)
  for (const [name, expected] of Object.entries(condition as ConditionMatch)) {
    const offered = values(name)
    if (expected === null) {
      if (offered) visible[name] = null
    } else if (typeof expected === "string") {
      if (!offered?.has(expected)) return any()
      visible[name] = expected
    } else if (expected) {
      const matches = expected.filter((value) => offered?.has(value))
      if (!matches.length) return any()
      visible[name] = matches
    }
  }
  return visible
}

function viewDimensions(
  plan: AccessViewPlan,
  documents: readonly Document[],
  resources: DimensionValueResources,
) {
  const sources =
    plan.derivedDimensionSources ??
    Object.fromEntries(
      Object.entries(plan.derivedDimensionViews ?? {}).map(([name, { view, role }]) => [
        name,
        { from: "navigation" as const, id: view, role },
      ]),
    )
  const available = new Map(
    Object.entries(sources).map(([name, reference]) => [
      name,
      publishedDimensionValueIds(reference, resources),
    ]),
  )
  function preference<T extends PreferenceChoices[string]>(name: string, choice: T) {
    const ids = available.get(name)
    if (!ids) return choice
    const values = choice.values.filter((value) => ids.has(value))
    if (!values.length) return
    return {
      ...choice,
      values,
      default: choice.default && (values.includes(choice.default) ? choice.default : values[0]),
    }
  }
  const localeKey = localeDimension(plan.editions)
  const localeFor = createLocaleResolver(documents, localeKey, plan.editions?.defaultLocale)
  function values(name: string, within: readonly Document[]) {
    return new Set(
      within.flatMap((document) => {
        const value = name === localeKey ? localeFor(document) : document.identity.dimensions[name]
        return value === undefined ? [] : [value]
      }),
    )
  }
  function choices(axes: DimensionDefinitions, within: readonly Document[]): DimensionDefinitions {
    return Object.fromEntries(
      Object.entries(axes).flatMap<[string, Dimension]>(([name, axis]) => {
        if (axis.kind === "preference") {
          const filtered = preference(name, { ...axis, values: dimensionValueIds(axis.values!) })
          return filtered
            ? [
                [
                  name,
                  {
                    ...filtered,
                    values: axis.values!.filter((value) =>
                      filtered.values.includes(typeof value === "string" ? value : value.id),
                    ),
                    defaults: axis.defaults?.filter(({ value }) => filtered.values.includes(value)),
                  },
                ],
              ]
            : []
        }
        const allowed = values(name, within)
        if (!allowed.size) return []
        const {
          default: preferred,
          fallback,
          values: declared,
          derivation: _derivation,
          defaults,
          ...presentation
        } = axis
        const available = declared?.filter((value) =>
          allowed.has(typeof value === "string" ? value : value.id),
        )
        return [
          [
            name,
            {
              ...presentation,
              ...(available?.length && { values: available }),
              ...(defaults && { defaults: defaults.filter(({ value }) => allowed.has(value)) }),
              ...(preferred && allowed.has(preferred) && { default: preferred }),
              ...(fallback && allowed.has(fallback) && { fallback }),
            },
          ],
        ]
      }),
    )
  }
  const visibleDeclarations = plan.dimensionDeclarations?.flatMap((declaration) => {
    const { owner } = declaration
    const within =
      owner.kind === "project"
        ? documents
        : documents.filter(({ identity }) =>
            owner.kind === "scope"
              ? identity.scope === owner.scope || identity.scope.startsWith(owner.scope + "/")
              : identity.scope === owner.scope && identity.id === owner.id,
          )
    if (!within.length) return []
    const definitions = choices(declaration.definitions, within)
    return Object.keys(definitions).length
      ? [
          {
            ...declaration,
            definitions,
            source: plan.privateSources.includes(declaration.source)
              ? "authorized publication"
              : declaration.source,
          },
        ]
      : []
  })
  function project(
    axes: DimensionDefinitions,
    owner: DimensionDeclaration["owner"],
  ): DimensionDefinitions {
    const inherited = visibleDeclarations?.filter(
      ({ owner: from }) =>
        from.kind === "project" ||
        (from.kind === "scope" &&
          owner.kind !== "project" &&
          (owner.scope === from.scope || owner.scope.startsWith(from.scope + "/"))) ||
        (from.kind === "document" &&
          owner.kind === "document" &&
          owner.scope === from.scope &&
          owner.id === from.id),
    )
    const offered = new Map<string, ReadonlySet<string>>()
    for (const scope of [...(inherited ?? [])])
      for (const [name, axis] of Object.entries(scope.definitions))
        offered.set(
          name,
          axis.values ? new Set(dimensionValueIds(axis.values)) : values(name, documents),
        )
    for (const [name, axis] of Object.entries(axes))
      offered.set(
        name,
        axis.values ? new Set(dimensionValueIds(axis.values)) : values(name, documents),
      )
    const project = (when: Condition) => restrictCondition(when, (name) => offered.get(name))
    return Object.fromEntries(
      Object.entries(axes).map(([name, axis]) => [
        name,
        {
          ...axis,
          ...(axis.when && { when: project(axis.when) }),
          ...(axis.defaults && {
            defaults: axis.defaults.map((rule) => ({ ...rule, when: project(rule.when) })),
          }),
          ...(axis.values && {
            values: axis.values.map((value) =>
              typeof value === "string" || !value.when
                ? value
                : { ...value, when: project(value.when) },
            ),
          }),
        },
      ]),
    )
  }
  const dimensionDeclarations = visibleDeclarations?.map((declaration) => ({
    ...declaration,
    definitions: project(declaration.definitions, declaration.owner),
  }))
  if (!plan.editions) return { dimensionDeclarations }
  const {
    axes,
    defaultLocale,
    defaultVersion,
    locales,
    profiles,
    compatibility,
    fallbackToDefaultLocale,
    entry,
  } = plan.editions
  const localeChoices = values(localeKey, documents)
  const versionChoices = values("version", documents)
  const editionAxes = axes && project(choices(axes, documents), { kind: "project" })
  const allows = (name: string, value: string) =>
    editionAxes?.[name]?.kind === "preference" || values(name, documents).has(value)
  const known = (selection: Readonly<Context>) =>
    Object.entries(selection).every(([name, value]) => allows(name, value))
  const visibleLocales = locales?.filter((locale) => localeChoices.has(locale))
  return {
    dimensionDeclarations,
    editions: {
      ...(editionAxes && { axes: editionAxes }),
      ...(visibleLocales?.length && { locales: visibleLocales }),
      ...(defaultLocale &&
        localeChoices.has(defaultLocale) && { defaultLocale, fallbackToDefaultLocale }),
      ...(defaultVersion && versionChoices.has(defaultVersion) && { defaultVersion }),
      ...(entry && documents.some((document) => document.identity.id === entry) && { entry }),
      ...(profiles && {
        profiles: Object.fromEntries(
          Object.entries(profiles).filter(([, selection]) => known(selection)),
        ),
      }),
      ...(compatibility && {
        compatibility: compatibility.flatMap((rule) => {
          const allow = Object.fromEntries(
            Object.entries(rule.allow).flatMap(([name, values]) => {
              const compatible = values.filter((value) => allows(name, value))
              return compatible.length ? [[name, compatible]] : []
            }),
          )
          return Object.keys(allow).length ? [{ ...rule, allow }] : []
        }),
      }),
    },
  }
}

/** Derive the build-safe view without invoking a context resolver or a policy. */
export function publicAccessView(plan: AccessViewPlan, documents: readonly Document[]): AccessView {
  const denied = walkDenied(
    plan.nodes,
    Object.keys(plan.nodes).filter((key) => plan.nodes[key]!.gates || plan.nodes[key]!.unavailable),
  )
  return allowedView(plan, documents, denied, true)
}

/** Resolve and apply authorization once for this request before constructing a Reader or any projection. */
export async function requestAccessView(
  plan: AccessViewPlan,
  documents: readonly Document[],
  access: AccessDefinition,
  request: Request,
): Promise<AccessView> {
  if (isAccessPrefetch(request)) return publicAccessView(plan, documents)
  if (!access || typeof access.session !== "function")
    throw new DocsError(
      "DOCS_ACCESS_INVALID",
      "A request-authorized publication requires its server access definition.",
    )
  const session = createAccessSession(access, request)
  const denied = new Set<string>()
  async function check(id: string, node: Node) {
    if (node.unavailable) denied.add(id)
    for (const { resource, rules } of node.gates ?? []) {
      if (await session.allows(rules, structuredClone(resource))) continue
      denied.add(id)
      break
    }
  }
  await check(site, plan.nodes[site]!)
  if (!denied.has(site)) await check(publication, plan.nodes[publication]!)
  if (!denied.has(site) && !denied.has(publication))
    await Promise.all(
      Object.keys(plan.nodes)
        .filter((id) => id !== site && id !== publication)
        .map((id) => check(id, plan.nodes[id]!)),
    )
  return allowedView(
    plan,
    documents,
    walkDenied(plan.nodes, denied),
    false,
    await session.account(),
  )
}
