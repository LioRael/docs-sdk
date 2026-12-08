import {
  canonicalJson,
  createEditions,
  createNavigation,
  documentEntityId,
  editionRoute,
  DocsError,
  isSourceAssetPath,
  markdownLinks,
  pageAnchors,
  parsePageFrontmatter,
  scopeBreadcrumbs,
} from "@docs-sdk-dev/core"
import { documentPropsJsonSchema, isDocumentProps } from "@docs-sdk-dev/reader/content-schema"
import {
  localizedTitles,
  localeDimension,
  selectContextProjection,
  sharedPageContext,
  type Manifest,
} from "@docs-sdk-dev/reader"
import {
  analyzeProjectSemantics,
  captureExpected,
  type Snapshot,
  digest,
  loadProject,
  pagesDirectory,
  prepareProjectAnalysis,
  pageTitles,
  replaceSnapshotInput,
  projectPath,
  projectRedirects,
  projectRouteStyle,
} from "@docs-sdk-dev/node/internal/project"
import {
  compileProjectNavigation,
  planProjectPublication,
  preparePublicPublicationView,
  publishDimensionPlacements,
  siteBasePath,
} from "@docs-sdk-dev/node/internal/publication"
import { navigationPath, resolveDocumentPresentation } from "@docs-sdk-dev/reader"
import { discoverConfig } from "@docs-sdk-dev/node/internal/project"
import { extensionIdentity } from "@docs-sdk-dev/core/extensions"
import { projectSymbols } from "@docs-sdk-dev/node/internal/project"

async function inspectProject(root: string, snapshot: Snapshot) {
  const { definition, model } = await prepareProjectAnalysis(root, snapshot)
  const compiled = await model.compile({ checkLinks: false })
  const { index } = analyzeProjectSemantics(compiled, definition, { derivations: false })
  const { access: plan } = planProjectPublication(snapshot, compiled, definition)
  const view = plan && preparePublicPublicationView(plan, definition, compiled, index, snapshot)
  const documents = view ? view.documents : compiled
  const declarations = view ? view.dimensionDeclarations : definition.dimensionDeclarations
  const titles = view
    ? view.navigationTitles
    : { ...pageTitles(snapshot), ...definition.site?.navigation?.titles }
  const views = view
    ? view.navigationViews
    : compileProjectNavigation(definition, documents, index, snapshot, titles)
  const redirects = view
    ? view.redirects
    : projectRedirects(
        documents,
        definition.redirects,
        definition.editions,
        definition.dimensions,
        definition.urls,
      )
  return {
    snapshot,
    definition,
    model,
    documents,
    declarations,
    editions: view ? view.editions : definition.editions,
    titles,
    views,
    redirects,
    index: view
      ? analyzeProjectSemantics(
          documents,
          { registry: definition.registry, entities: view.entities, relations: view.relations },
          { derivations: false },
        ).index
      : index,
    restricted: !!view,
    accessView: view,
    privateSources: new Set(plan?.privateSources),
  }
}

export async function explainProject(
  root: string,
  { target, expectedSnapshot }: { target: string; expectedSnapshot?: string },
) {
  const snapshot = await captureExpected(root, expectedSnapshot)
  // Registration is meaningful even when a source cannot be read or a document cannot compile.
  if (target.startsWith("extension:")) {
    const definition = await loadProject(root, snapshot, undefined, false, {
      declarationsOnly: true,
    })
    const registry = definition.registry
    const extension = registry?.ordered.find((item) => extensionIdentity(item) === target.slice(10))
    if (!extension) return { status: "not-found", target, snapshot: snapshot.revision }
    const source = registry!.origins.get(extension)
    const descriptor = registry!.descriptor[registry!.ordered.indexOf(extension)]
    return {
      status: "exact",
      kind: "extension",
      target,
      snapshot: snapshot.revision,
      source: source && isSourceAssetPath(source) ? source : undefined,
      enabledBy:
        definition.extensionActivations?.get(extensionIdentity(extension)) ??
        "extension-dependency",
      contributedBy: registry!.ordered
        .filter((item) => item.extends?.includes(extension))
        .map(extensionIdentity),
      extension: descriptor,
      skill: extension.skill || undefined,
      dependencies: {
        extends: extension.extends?.map(extensionIdentity),
        requires: extension.requires,
        optional: extension.optionalRequires,
      },
    }
  }
  const state = await inspectProject(root, snapshot)
  const publicSource = (source: string | undefined): source is string =>
    source !== undefined && isSourceAssetPath(source) && !state.privateSources.has(source)
  const siteUrl = state.definition.site?.url
  const local = target.startsWith("/") && !target.startsWith("//")
  const absolute =
    siteUrl && /^https?:\/\//.test(target) && URL.canParse(target) ? new URL(target) : undefined
  const address = local
    ? new URL(target, "https://docs.invalid")
    : absolute && absolute.origin === new URL(siteUrl!).origin
      ? absolute
      : undefined
  const prefix = siteBasePath(siteUrl)
  const pathname = address?.pathname ?? target
  const path =
    address && prefix && (pathname === prefix || pathname.startsWith(prefix + "/"))
      ? pathname.slice(prefix.length) || "/"
      : pathname
  const route = address && !path.endsWith("/") ? path + "/" : path
  const redirect = state.redirects.find((item) => item.from === route)
  const lookup = redirect?.to ?? route
  const exact = state.documents.filter((page) =>
    [page.route, page.key, documentEntityId(page.identity)].includes(lookup),
  )
  const candidates = exact.length
    ? exact
    : state.documents.filter(
        (page) =>
          [page.identity.scope + "/" + page.identity.id, page.identity.id].includes(lookup) ||
          page.provenance.some((item) => item.source === target && publicSource(item.source)),
      )
  if (!candidates.length) {
    const resources = projectSymbols(
      {
        snapshot,
        definition: state.definition,
        documents: state.documents,
        index: state.index,
      },
      {
        publicOnly: true,
        visibility: state.accessView && {
          view: state.accessView,
          privateSources: state.privateSources,
        },
      },
    ).filter(
      ({ kind, id, file }) =>
        !["document", "section", "entity"].includes(kind) &&
        (id === target || kind + ":" + id === target || file === target) &&
        (!file || publicSource(file)),
    )
    if (resources.length)
      return {
        status: resources.length === 1 ? "exact" : "ambiguous",
        kind: "resource",
        target,
        snapshot: snapshot.revision,
        resources,
      }
    const entity = state.index.entities.find((entry) => entry.id === target)
    if (entity)
      return {
        status: "exact",
        kind: "entity",
        target,
        snapshot: snapshot.revision,
        variants: entity.variants.map(({ variantId, context, provenance }) => ({
          id: variantId,
          context,
          sources: [...new Set(provenance.map((item) => item.source).filter(publicSource))],
        })),
      }
    return {
      status: "not-found",
      target,
      snapshot: snapshot.revision,
      reason: "No matching public route, document identity, source, entity or enabled extension.",
    }
  }
  if (candidates.length > 1)
    return {
      status: "ambiguous",
      target,
      snapshot: snapshot.revision,
      candidates: candidates.map(({ key, route }) => ({ key, route })),
    }
  const canonical = candidates[0]!
  const requested = address
    ? sharedPageContext({}, address.searchParams.get("pm"), address.searchParams)
    : {}
  const placements: Pick<Manifest, "dimensionPlacements" | "navigationViews"> & {
    documents: typeof state.documents
  } = { documents: state.documents, navigationViews: state.views }
  publishDimensionPlacements(placements, state.definition.derivedDimensionSources)
  const editionOptions = {
    declarations: [
      ...(state.declarations ?? []),
      ...state.documents.flatMap(({ dimensionDeclarations }) => dimensionDeclarations ?? []),
    ],
    editions: state.editions,
    dimensions: state.definition.dimensions,
    dimensionPlacements: placements.dimensionPlacements,
  }
  const reading = createEditions(state.documents, editionOptions).runtime.inspect(
    canonical.identity,
    {
      requested,
      edition: canonical.identity.dimensions,
    },
  )
  const page =
    (canonical.contextVariants &&
      selectContextProjection(
        canonical.contextVariants,
        reading.effective,
        canonical.contextDefaults,
      )?.document) ??
    canonical
  const navigation = createNavigation(state.documents, {
    ...editionOptions,
    views: state.views,
    labels: localizedTitles(
      state.titles,
      page.identity.dimensions[localeDimension(state.editions)],
      state.editions?.defaultLocale,
    ),
  }).for(page, reading.effective)
  const { group, theme, ...presentation } = resolveDocumentPresentation(page, navigation)
  const directoryItem = navigation.groups.flatMap(({ items }) => items).find((item) => item.current)
  const defaults = (page.defaultOrigins ?? []).filter(({ source }) => publicSource(source))
  const entity = documentEntityId(page.identity)
  const authored = page.origin?.authored ?? page.provenance[0]?.source
  const source = publicSource(authored)
    ? authored
    : page.provenance.find(({ source }) => publicSource(source))?.source
  const style = projectRouteStyle(state.definition)
  const binding = state.model.pages.find(
    (input) =>
      input.routeParameters &&
      editionRoute(
        { scope: input.scope, id: input.id, dimensions: input.dimensions ?? {} },
        input.slug ?? input.id,
        style,
        input.placementRoute,
        input.routeDimensions,
      ) === page.route,
  )
  const declaration =
    binding ?? (source && state.model.pages.find((input) => input.file === source))
  const props = declaration ? (declaration.props ?? declaration.content?.parameters) : undefined
  const reads = [
    ...new Set(
      page.sections.flatMap(({ artifacts }) =>
        artifacts.flatMap(
          ({ valueReads }) => valueReads?.map(({ ref }) => ref.kind + "." + ref.key) ?? [],
        ),
      ),
    ),
  ]
  const values = source && state.model.namedValues(source)
  const named = values
    ? Object.keys(values.named).flatMap((name) => {
        const origin = values.namedOrigins[name]
        return !origin ? [{ name }] : publicSource(origin.source) ? [{ name, ...origin }] : []
      })
    : []
  const templateSource = page.template && state.definition.templates?.get(page.template.id)?.source
  const layout = page.nativeView?.layout ?? page.presentation?.layout
  const projectSource = discoverConfig(snapshot.files).entry
  const outlineName =
    page.outlineView === undefined ? state.definition.outlineDefault : page.outlineName
  const outlineResource =
    outlineName &&
    state.definition
      .resourceOrigins?.()
      .find(({ kind, id, file }) => kind === "outline" && id === outlineName && publicSource(file))
  const sourceBinding = page.sourceBinding
  const sourceResource =
    sourceBinding &&
    state.definition
      .resourceOrigins?.()
      .find(
        ({ kind, id, file, restricted }) =>
          kind === "source" && id === sourceBinding.source && !restricted && publicSource(file),
      )
  return {
    status: "exact",
    kind: "document",
    target,
    snapshot: snapshot.revision,
    route: page.route,
    identity: page.identity,
    ...(redirect && { redirect }),
    ...(address?.hash && {
      anchor: (() => {
        const fragment = address.hash.slice(1)
        let id = fragment
        try {
          id = decodeURIComponent(fragment)
        } catch {
          // Keep malformed fragment bytes so callers can identify the broken URL.
        }
        return { id, exists: !!reading.document && pageAnchors(page).includes(id) }
      })(),
    }),
    source,
    origin: page.origin?.kind ?? "authored",
    discovery:
      page.origin?.kind === "generated"
        ? "generated"
        : !authored || !state.model.discoversPage(authored)
          ? "declared-source"
          : authored.startsWith(pagesDirectory + "/")
            ? "pages-directory"
            : authored.startsWith("content/")
              ? "content-directory"
              : "directory",
    template: page.template && {
      ...page.template,
      source: publicSource(templateSource) ? templateSource : undefined,
    },
    binding: page.binding,
    ...(sourceResource && {
      sourceBinding: { ...sourceBinding!, declaration: sourceResource.file },
    }),
    ...(binding?.routeParameters && {
      routeParameters: binding.routeParameters,
      routeDimensions: binding.routeDimensions,
      routeSources: binding.provenance?.filter(({ source }) => publicSource(source)),
    }),
    defaults,
    outline: {
      selection:
        page.outlineView === null
          ? "host-default"
          : page.outlineView
            ? "scoped"
            : state.definition.site?.outline
              ? "project"
              : "host-default",
      view: page.outlineView === undefined ? state.definition.site?.outline : page.outlineView,
      ...(outlineName && { name: outlineName }),
      ...(outlineResource && {
        definition: outlineResource.file,
        extension: outlineResource.extension,
      }),
      source:
        defaults.findLast(({ field }) => field === "outline")?.source ??
        (page.outlineView === undefined &&
        state.definition.site?.outline &&
        publicSource(projectSource)
          ? projectSource
          : undefined),
    },
    ...((props ||
      (declaration && (declaration.state || declaration.derivedState)) ||
      reads.length ||
      named.length) && {
      documentValues: {
        props: isDocumentProps(props) ? documentPropsJsonSchema(props) : undefined,
        state: declaration && declaration.state ? Object.keys(declaration.state) : undefined,
        derivedState:
          declaration && declaration.derivedState
            ? Object.keys(declaration.derivedState)
            : undefined,
        reads,
        ...(named.length && { named }),
      },
    }),
    context: {
      dimensions: page.identity.dimensions,
      defaults: Object.keys(page.contextScope?.values ?? {}),
      ...(page.contextScope?.locked && { locked: page.contextScope.locked }),
      requested,
      effective: reading.effective,
      applicable: !!reading.document,
      reasons: reading.reasons,
    },
    dependencies: state.index.relations
      .filter(({ source, target }) => source === entity || target === entity)
      .map(({ source, target, type }) => ({ source, target, type })),
    theme: state.definition.site?.theme ? "project" : "default",
    presentation: {
      navigationGroup: group,
      document: page.presentation,
      resolved: presentation,
      theme: {
        navigationGroup: theme,
        document: page.meta?.theme,
        origin: defaults.findLast(({ field }) => field === "theme"),
      },
    },
    layout:
      layout === false || (typeof layout === "string" && ["home", "docs", "full"].includes(layout))
        ? layout
        : undefined,
    dimensions: state.declarations
      ?.filter(({ owner }) => owner.kind === "project" || owner.scope === page.identity.scope)
      .map(({ owner, source, definitions }) => ({
        owner,
        source: publicSource(source) ? source : undefined,
        names: Object.keys(definitions),
      })),
    navigation: {
      path: scopeBreadcrumbs(navigation.sections),
      directory: directoryItem ? "included" : "omitted",
      reason: directoryItem
        ? "directory-placement"
        : page.navigationHidden
          ? "hidden-by-effective-metadata"
          : "no-directory-placement",
      views: Object.entries(navigation.views ?? {}).map(([name, view]) => ({
        name,
        placements: navigationPath(view, page.key).breadcrumbs.map(({ id, title }) => ({
          id,
          title,
        })),
      })),
      previous: navigation.previous?.route,
      next: navigation.next?.route,
    },
    sections: page.sections.map((section) => ({
      id: section.id,
      source: [
        ...new Set(
          section.artifacts
            .flatMap((item) => item.provenance.map((entry) => entry.source))
            .filter(publicSource),
        ),
      ],
      derivedFrom: [...new Set(section.artifacts.flatMap((item) => item.derivedFrom ?? []))],
    })),
  }
}

const validAddress = /^(?:[a-z0-9]+(?:[.-][a-z0-9]+)*\/)*[a-z0-9]+(?:[.-][a-z0-9]+)*$/
export interface NewDocument {
  path: string
  title?: string
  format?: "markdown" | "mdx" | "json"
  review?: string
}

function newDocumentExtension(format: NewDocument["format"] = "markdown") {
  return format === "json" ? ".doc.json" : format === "mdx" ? ".mdx" : ".md"
}

function newDocumentSource(input: NewDocument, file: string) {
  const { path, format } = input
  const title =
    input.title ??
    path
      .split("/")
      .at(-1)!
      .split(/[-.]/)
      .map((word) => word[0]!.toUpperCase() + word.slice(1))
      .join(" ")
  if (!title.trim() || /[\r\n<>]/.test(title))
    throw new DocsError("DOCS_NEW_TITLE", "Provide a single line of heading text.", {
      source: file,
    })
  return format === "json"
    ? JSON.stringify({ kind: "document", schemaVersion: 2, title, blocks: [] }, null, 2) + "\n"
    : "# " + title + "\n"
}

async function prepareNew(root: string, input: NewDocument) {
  const { path, format } = input
  if (!validAddress.test(path))
    throw new DocsError("DOCS_NEW_PATH", "Use a content-relative name such as guide/install.")
  const snapshot = await captureExpected(root)
  const { model } = await prepareProjectAnalysis(root, snapshot)
  const extension = newDocumentExtension(format)
  const authored = model.pages.map(({ file }) => file)
  const legacy = authored.filter((file) => file.startsWith(pagesDirectory + "/"))
  const flat = authored.filter(
    (file) => file.startsWith("content/") && !file.startsWith(pagesDirectory + "/"),
  )
  const scope = path.split("/").slice(0, -1).join("/")
  const inScope = (file: string, base: string) =>
    !!scope && file.startsWith(base + "/" + scope + "/")
  const directory =
    !flat.some((file) => inScope(file, "content")) &&
    (legacy.some((file) => inScope(file, pagesDirectory)) || (!flat.length && legacy.length))
      ? pagesDirectory
      : "content"
  const file = directory + "/" + path + extension
  if (snapshot.files.has(file))
    throw new DocsError("DOCS_WRITE_CONFLICT", "A source already exists here.", { source: file })
  const source = newDocumentSource(input, file)
  const updated = await prepareProjectAnalysis(root, replaceSnapshotInput(snapshot, file, source))
  const candidate = await updated.model.compile()
  const page = candidate.find(
    (entry) =>
      entry.origin?.authored === file || entry.provenance.some((item) => item.source === file),
  )
  if (!page)
    throw new DocsError("DOCS_NEW_PATH", "This destination is excluded from document discovery.", {
      source: file,
    })
  const { sourceReview } = await import("@docs-sdk-dev/node/internal/authoring")
  return {
    status: "preview",
    ...sourceReview(file, null, source, snapshot.revision),
    snapshot: snapshot.revision,
    source,
    route: page.route,
    identity: page.identity,
  }
}

export async function newDocument(root: string, input: NewDocument) {
  if (!input.review) return prepareNew(root, input)
  const { commitReviewedSource, readAppliedSourceReview, withSourceLock } =
    await import("@docs-sdk-dev/node/internal/authoring")
  return withSourceLock(root, async () => {
    const review = input.review!
    const replay = await readAppliedSourceReview(root, review, "content.new.apply")
    const suffix = input.path + newDocumentExtension(input.format)
    if (
      replay?.sourceRevision === null &&
      (replay.file === "content/" + suffix || replay.file === pagesDirectory + "/" + suffix) &&
      replay.source === newDocumentSource(input, replay.file)
    )
      return { ...replay, status: "already_current", sourceApplied: false }
    const plan = await prepareNew(root, input)
    const legacy = digest(canonicalJson([plan.snapshot, plan.file, plan.source, plan.route]))
    if (plan.review !== input.review && legacy !== input.review)
      throw new DocsError(
        "DOCS_PLAN_STALE",
        "Review the current project before creating the document.",
      )
    await commitReviewedSource(
      root,
      plan.file,
      null,
      plan.source,
      plan.snapshot,
      "content.new.apply",
    )
    return { ...plan, status: "applied", sourceApplied: true }
  })
}

export interface FixInput {
  file?: string
  review?: string
}

async function prepareFix(root: string, input: FixInput) {
  const state = await inspectProject(root, await captureExpected(root))
  const routes = new Map(state.documents.map((page) => [page.route, page]))
  const redirects = new Map(
    state.redirects.filter(({ to }) => routes.has(to)).map(({ from, to }) => [from, to]),
  )
  const authored = new Set(state.model.pages.map(({ file }) => file))
  const local = new Set(
    state.documents.flatMap(({ origin, provenance }) => {
      const file =
        origin?.authored ?? (origin?.kind === "generated" ? undefined : provenance[0]?.source)
      return file && authored.has(file) ? [file] : []
    }),
  )
  const { sourceReview } = await import("@docs-sdk-dev/node/internal/authoring")
  const repairs = []
  for (const file of [...local].sort()) {
    if (
      state.privateSources.has(file) ||
      (input.file && input.file !== file) ||
      !/\.mdx?$/.test(file)
    )
      continue
    const entry = state.snapshot.files.get(file)
    if (!entry || entry.git) continue
    const { end } = parsePageFrontmatter(entry.text.split("\n"), file)
    const lines = entry.text.split("\n")
    const start = lines.slice(0, end).reduce((length, line) => length + line.length + 1, 0)
    const links = markdownLinks(entry.text.slice(start), {
      mdx: file.endsWith(".mdx"),
      sourceRanges: true,
      lineOffset: end,
    })
    const edits = links.flatMap((link) => {
      if (!link.pathRange || link.image || link.media || !/^\/[^/?#]/.test(link.url)) return []
      const raw = /^([^?#]*)([^#]*)(?:#(.*))?$/.exec(link.url)!
      const path = raw[1]!
      const route = path.endsWith("/") ? path : path + "/"
      const replacement = redirects.get(route)
      if (!replacement) return []
      const target = routes.get(replacement)
      if (!target) return []
      if (raw[3]) {
        try {
          if (!pageAnchors(target).includes(decodeURIComponent(raw[3]))) return []
        } catch {
          return []
        }
      }
      return [
        {
          from: link.url,
          to: replacement + link.url.slice(path.length),
          replacement,
          line: link.line,
          start: start + link.pathRange.start,
          end: start + link.pathRange.end,
        },
      ]
    })
    if (!edits.length) continue
    let after = entry.text
    for (const edit of [...edits].sort((a, b) => b.start - a.start))
      after = after.slice(0, edit.start) + edit.replacement + after.slice(edit.end)
    repairs.push({
      ...sourceReview(file, entry.text, after, state.snapshot.revision),
      after,
      edits: edits.map(({ from, to, line }) => ({ from, to, line })),
    })
  }
  return { snapshot: state.snapshot.revision, repairs }
}

export async function fixProject(root: string, input: FixInput) {
  if (!input.review) {
    const { diagnose } = await import("./diagnostics.js")
    const diagnostics = await diagnose(root)
    try {
      const { snapshot, repairs } = await prepareFix(root, input)
      if (snapshot !== diagnostics.snapshotRevision)
        throw new DocsError("DOCS_PLAN_STALE", "Project changed during repair preview.")
      return {
        status: "preview",
        snapshot,
        repairs: repairs.map(({ after: _after, ...item }) => item),
        diagnostics: diagnostics.diagnostics,
      }
    } catch (error) {
      if (!(error instanceof DocsError) || error.code === "DOCS_PLAN_STALE") throw error
      return {
        status: "preview",
        snapshot: diagnostics.snapshotRevision,
        repairs: [],
        diagnostics: diagnostics.diagnostics,
      }
    }
  }
  const { commitReviewedSource, readAppliedSourceReview, withSourceLock } =
    await import("@docs-sdk-dev/node/internal/authoring")
  return withSourceLock(root, async () => {
    const replay = await readAppliedSourceReview(root, input.review!, "content.fix.apply")
    if (replay && (!input.file || input.file === replay.file))
      return {
        status: "already_current",
        sourceApplied: false,
        snapshot: replay.snapshot,
        file: replay.file,
        edits: [],
      }
    const { snapshot, repairs } = await prepareFix(root, input)
    const selected = repairs.find(
      (repair) =>
        repair.review === input.review ||
        digest(canonicalJson([snapshot, repair.file, repair.sourceRevision, repair.after])) ===
          input.review,
    )
    if (!selected)
      throw new DocsError("DOCS_PLAN_STALE", "Preview the current fixes before applying.")
    await projectPath(root, selected.file, selected.file.endsWith(".mdx") ? ".mdx" : ".md")
    await commitReviewedSource(
      root,
      selected.file,
      selected.sourceRevision,
      selected.after,
      snapshot,
      "content.fix.apply",
    )
    return {
      status: "applied",
      sourceApplied: true,
      snapshot,
      file: selected.file,
      edits: selected.edits,
    }
  })
}
