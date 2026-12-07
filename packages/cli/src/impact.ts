import { projectDerivationOptions } from "@docs-sdk-dev/node/internal/authoring"
import { captureThemePackage, themePackagePrefix } from "@docs-sdk-dev/node/internal/registry"
import { readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import {
  analyzeDerivations,
  compileNavigationViews,
  canonicalJson,
  buildSemanticIndex,
  encodeSemanticShards,
  DocsError,
  removedRoutes,
  type Document,
  type SemanticIndex,
} from "@docs-sdk-dev/core"
import { localeDimension, type Manifest } from "@docs-sdk-dev/reader"
import {
  analyzeImpact,
  checkContracts,
  diffSemanticIndexes,
  type FileChange,
  type SemanticDiff,
  type SourceIndex,
} from "@docs-sdk-dev/core"
import {
  createSemanticReader,
  createSemanticLoader,
  decodeArtifactInventory,
  openPinnedReader,
} from "@docs-sdk-dev/reader"
import { publicationRecord, verifyPublicationInputs } from "@docs-sdk-dev/node/internal/publication"
import { changedAssetReaders, assetReaders } from "@docs-sdk-dev/node/internal/authoring"
import { documentOrderDiffers } from "@docs-sdk-dev/node/internal/publication"
import {
  captureExpected,
  digest,
  loadProject,
  pageTitles,
  presentationRevision,
  project,
  projectRedirects,
  toolchainState,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import { webEnvironmentInput } from "@docs-sdk-dev/node/internal/project-inputs"
import { chunkOffset } from "./read-chunk.js"
import { siteBasePath, siteRoot } from "./web.js"

type CompiledProject = {
  snapshot: Snapshot
  definition: Awaited<ReturnType<typeof loadProject>>
  documents: readonly Document[]
  index: SemanticIndex
  contracts?: ReturnType<typeof checkContracts> | null
}

function changedKeys(
  previous: Map<string, string | undefined>,
  current: Map<string, string | undefined>,
) {
  return [...new Set([...previous.keys(), ...current.keys()])]
    .filter(
      (key) => previous.has(key) !== current.has(key) || previous.get(key) !== current.get(key),
    )
    .sort()
}

export interface ImpactOptions {
  mode?: "semantic" | "files"
  against?: string
  baselinePin?: string
  expectedSnapshot?: string
}

/**
 * Compare the project with the snapshot of the published build and explain which documents the differences affect.
 * The baseline is the host's record of the last local build; a build made elsewhere has none and is refused rather
 * than compared against a guess.
 *
 * `semantic` mode (the default) compiles the current project and compares it with the published semantic index fact by
 * fact, so an edit to one operation in a spec reports only that operation's page, and effects that file attribution
 * cannot see (a helper the project imports) are found. Rendering-only inputs (stylesheet, toolchain) and navigation
 * changes still recommend rebuilding all pages. `files` mode is the attribution-only analysis; semantic mode falls back
 * to it, saying why, when the project does not compile. It also lists `removedRoutes`: URLs the baseline served, as a
 * page or a redirect, that the current project serves as neither, so links to them would break.
 */
export async function impact(
  root: string,
  options: ImpactOptions = {},
  compiled?: CompiledProject,
) {
  if (options.baselinePin && !options.against)
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "A baseline inventory pin requires an explicit build directory.",
      { field: "input.baselinePin" },
    )
  if (options.against && options.mode === "files")
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "File attribution needs the local build's file map; use semantic mode with against.",
      { field: "input.mode" },
    )
  const directory = await realpath(resolve(root, options.against ?? "dist/site")).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error
      throw new DocsError(
        "DOCS_BUILD_MISSING",
        options.against
          ? `No build at ${options.against}.`
          : "Build the project before analyzing impact.",
      )
    },
  )
  const readOutput = (file: string) => readFile(resolve(directory, file))
  const inventoryBytes = options.baselinePin ? await readOutput("artifacts.json") : undefined
  const publication =
    options.baselinePin && inventoryBytes
      ? await openPinnedReader(options.baselinePin, {
          sha256: digest,
          readBytes: (path) =>
            path === "artifacts.json" ? Promise.resolve(inventoryBytes) : readOutput(path),
        })
      : undefined
  const readBaseline =
    publication?.readText ?? ((file: string) => readFile(resolve(directory, file), "utf8"))
  const manifest =
    publication?.manifest ??
    (JSON.parse(
      await readBaseline("manifest.json").catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error
        throw new DocsError(
          "DOCS_BUILD_MISSING",
          `No manifest.json in ${options.against ?? "dist/site"}.`,
        )
      }),
    ) as Manifest)
  if (!manifest.snapshot || !manifest.dependencies || manifest.semantic?.schemaVersion !== 2)
    throw new DocsError(
      "DOCS_SNAPSHOT_MISSING",
      "This build records no snapshot or dependencies. Rebuild with this version.",
    )
  const sources = JSON.parse(await readBaseline(manifest.dependencies.path)) as SourceIndex
  const current = compiled?.snapshot ?? (await captureExpected(root, options.expectedSnapshot))
  const changes: FileChange[] = []
  let baseline: { revision: string; buildRevision?: string; directory?: string }
  let unchecked: string[] = []
  if (options.against) {
    // Another build (a base branch in CI) publishes its source revisions and lockfile revision, not its file map, so
    // file changes come from those records and everything else is reported as unchecked rather than assumed unchanged.
    for (const [path, entry] of Object.entries(sources.sources)) {
      if (!entry.revisions.length || path.startsWith("@") || path.startsWith("public/")) continue
      const file = current.files.get(path)
      if (!file) changes.push({ path, change: "removed" })
      else if (!entry.revisions.includes(file.revision)) changes.push({ path, change: "modified" })
    }
    const previousPublic = Object.keys(manifest.snapshot.roles).filter((path) =>
      path.startsWith("public/"),
    )
    const publicPaths = new Set([...previousPublic, ...current.publicAssets.keys()])
    if (publicPaths.size) {
      const inventory = inventoryBytes
        ? decodeArtifactInventory(inventoryBytes)
        : await readOutput("artifacts.json").then(decodeArtifactInventory, (error) => {
            if (error.code !== "ENOENT") throw error
            return undefined
          })
      for (const path of publicPaths) {
        const outputPath = path.slice("public/".length)
        const file = current.files.get(path)
        if (!Object.hasOwn(manifest.snapshot.roles, path)) changes.push({ path, change: "added" })
        else if (!file) changes.push({ path, change: "removed" })
        else {
          const previous =
            inventory?.files[outputPath]?.sha256 ??
            digest(await (publication?.readBytes ?? readOutput)(outputPath))
          if (file.revision !== previous) changes.push({ path, change: "modified" })
        }
      }
    }
    if (manifest.snapshot.lockfiles) {
      const before = manifest.snapshot.lockfiles
      const after = toolchainState(current.files).lockfiles
      for (const path of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (before[path] !== after[path] && !changes.some((change) => change.path === path))
          changes.push({
            path,
            change: !Object.hasOwn(before, path)
              ? "added"
              : !Object.hasOwn(after, path)
                ? "removed"
                : "modified",
          })
      }
    } else {
      const lockfile = current.files.has("bun.lock") ? "bun.lock" : "package-lock.json"
      if (
        manifest.snapshot.toolchain &&
        current.files.get(lockfile)?.revision !== manifest.snapshot.toolchain
      )
        changes.push({ path: lockfile, change: "modified" })
    }
    const projectionInputs = manifest.snapshot.projectionInputs ?? {}
    const changedPaths = new Set(changes.map((change) => change.path))
    for (const [path, before] of Object.entries(projectionInputs)) {
      if (path.startsWith(themePackagePrefix)) continue
      const after = current.files.get(path)?.revision ?? null
      if (before !== after && !changedPaths.has(path))
        changes.push({
          path,
          change: before === null ? "added" : after === null ? "removed" : "modified",
        })
    }
    unchecked = Object.entries(manifest.snapshot.roles)
      .filter(
        ([path, role]) =>
          role === "projection" &&
          !Object.hasOwn(projectionInputs, path) &&
          !path.startsWith("public/"),
      )
      .map(([path]) => path)
    for (const path of current.files.keys())
      if (webEnvironmentInput(path) && !unchecked.includes(path)) unchecked.push(path)
    baseline = {
      revision: manifest.snapshot.revision,
      buildRevision: manifest.buildRevision,
      directory: options.against,
    }
  } else {
    const local =
      (await publicationRecord(root, manifest.buildRevision)) ??
      (await readFile(resolve(root, ".docs-sdk/snapshot.json"), "utf8").then(
        (text) =>
          JSON.parse(text) as {
            revision: string
            buildRevision: string
            files: Record<string, string>
          },
        (error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error
          return null
        },
      ))
    if (
      !local ||
      local.buildRevision !== manifest.buildRevision ||
      local.revision !== manifest.snapshot.revision
    )
      throw new DocsError(
        "DOCS_SNAPSHOT_MISSING",
        "No local record of the published build's inputs. Run docs build here, or pass against.",
      )
    verifyPublicationInputs(local, manifest.snapshot)
    for (const [path, file] of current.files) {
      const before = local.files[path]
      if (before === undefined) changes.push({ path, change: "added" })
      else if (before !== file.revision) changes.push({ path, change: "modified" })
    }
    for (const path of Object.keys(local.files))
      if (!current.files.has(path)) changes.push({ path, change: "removed" })
    baseline = { revision: local.revision, buildRevision: manifest.buildRevision }
  }
  for (const [path, before] of Object.entries(manifest.snapshot.projectionInputs ?? {})) {
    if (!path.startsWith(themePackagePrefix)) continue
    const after = await captureThemePackage(root, path.slice(themePackagePrefix.length))
    if (before !== after?.revision) changes.push({ path, change: after ? "modified" : "removed" })
  }
  const semantic = createSemanticLoader(manifest.semantic, readBaseline, { digest })
  const roles = {
    ...manifest.snapshot.roles,
    ...Object.fromEntries(
      [...current.publicAssets.keys()].map((path) => [path, "projection" as const]),
    ),
  }
  const webEnvironmentChanges = changes.filter(({ path }) => webEnvironmentInput(path))
  for (const { path } of webEnvironmentChanges) roles[path] = "projection"
  const webEnvironmentUnchecked =
    options.against !== undefined && unchecked.some(webEnvironmentInput)
  const environmentChanged = current.environment?.revision !== manifest.snapshot.environmentRevision
  if (
    !sources.publicAssets &&
    changes.some((change) => change.change !== "added" && change.path.startsWith("public/"))
  )
    unchecked.push("public asset links in the older baseline")
  const base = {
    ...(environmentChanged && { environmentChanged }),
    baseline: {
      snapshot: baseline.revision,
      buildRevision: manifest.buildRevision,
      ...(baseline.directory ? { directory: baseline.directory } : {}),
      ...(options.baselinePin ? { inventoryRevision: options.baselinePin } : {}),
    },
    current: current.revision,
    ...(options.against || unchecked.length
      ? {
          unchecked: options.against
            ? [...unchecked, "files the baseline build did not record as sources"]
            : unchecked,
        }
      : {}),
  }
  const publicChanges = changes.filter((change) => change.path.startsWith("public/"))
  const baselineAssetDependants = changedAssetReaders(publicChanges, sources.publicAssets)
  const files = async (fallback?: unknown) => ({
    ...base,
    mode: "files" as const,
    ...(fallback ? { fallback } : {}),
    ...(baselineAssetDependants.length > 0 && { assetDependants: baselineAssetDependants }),
    ...(await analyzeImpact({ changes, sources, roles, semantic })),
    ...(environmentChanged && { coverage: "conservative" as const }),
    ...((environmentChanged || webEnvironmentChanges.length > 0) && {
      recommendation: "rebuild-all" as const,
    }),
    shardsRead: semantic.loaded().length,
  })
  if (options.mode === "files") return files()
  let after
  let currentDerivations: ReturnType<typeof buildSemanticIndex>["derivations"]
  let currentPresentation: string
  let navigationOrderChanged: boolean
  let contractsChanged: boolean
  let contractPolicyChanged: boolean | undefined
  let changedAssets: string[]
  let assetDependants: ReturnType<typeof changedAssetReaders>
  let sourceAssetLinksUnchecked: boolean
  let changedReceipts: string[]
  let removed: string[]
  try {
    const definition = compiled?.definition ?? (await loadProject(root, current))
    const assets = (
      sources: readonly { assets?: readonly { path: string; revision?: string }[] }[],
    ) =>
      new Map(
        sources.flatMap(({ assets }) =>
          (assets ?? []).map(({ path, revision }) => [path, revision] as const),
        ),
      )
    const beforeSources = manifest.sources ?? []
    const afterSources = definition.publishedSources ?? []
    const receipts = (sources: typeof beforeSources) =>
      new Map(sources.map((item) => [item.scope, canonicalJson(item)]))
    const beforeAssets = assets(beforeSources)
    const afterAssets = assets(afterSources)
    changedAssets = changedKeys(beforeAssets, afterAssets)
    const sourceAssetChanges = changedAssets.map((path): FileChange => ({
      path: "/" + path,
      change: !beforeAssets.has(path) ? "added" : !afterAssets.has(path) ? "removed" : "modified",
    }))
    sourceAssetLinksUnchecked =
      !sources.sourceAssets && sourceAssetChanges.some((change) => change.change !== "added")
    changedReceipts = changedKeys(receipts(beforeSources), receipts(afterSources))
    const documents = compiled?.documents ?? (await project(current, definition).compile())
    navigationOrderChanged = documentOrderDiffers(manifest.documents, documents)
    const changedPublicFiles = new Set(
      publicChanges.filter((change) => change.change !== "removed").map((change) => change.path),
    )
    const changedSourceAssets = new Set(
      sourceAssetChanges
        .filter((change) => change.change !== "removed")
        .map((change) => change.path),
    )
    assetDependants = [
      ...changedAssetReaders(
        publicChanges,
        sources.publicAssets,
        assetReaders(documents, changedPublicFiles, "public"),
      ),
      ...changedAssetReaders(
        sourceAssetChanges,
        sources.sourceAssets,
        assetReaders(documents, changedSourceAssets, ""),
      ),
    ]
    if (compiled) after = compiled.index
    else {
      const { index, diagnostics, derivations } = buildSemanticIndex(documents, {
        digest,
        registry: definition.registry,
        relations: definition.relations,
        entities: definition.entities,
        derivations: projectDerivationOptions(current, definition),
      })
      if (diagnostics.length)
        throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, {
          source: diagnostics[0]!.source,
        })
      after = index
      currentDerivations = derivations
    }
    const views = definition.site?.navigation?.views
    if (views || manifest.navigationViews)
      navigationOrderChanged ||=
        canonicalJson(manifest.navigationViews) !==
        canonicalJson(
          views || definition.registry?.ordered.some((extension) => extension.navigation?.transform)
            ? compileNavigationViews(
                views,
                documents,
                after,
                definition.registry?.ordered,
                { ...pageTitles(current), ...definition.site?.navigation?.titles },
                definition.editions?.defaultLocale,
                localeDimension(definition.editions),
                definition.site?.navigation?.viewSources,
              )
            : undefined,
        )
    const contracts =
      compiled?.contracts === null
        ? null
        : (compiled?.contracts ??
          checkContracts(after, createSemanticReader(after), {
            config: definition.contracts,
            additionalContracts: definition.contractRules,
            derivations:
              currentDerivations?.rows ??
              analyzeDerivations(documents, after, projectDerivationOptions(current, definition))
                .rows,
          }))
    contractPolicyChanged =
      manifest.contracts?.configRevision === undefined
        ? undefined
        : manifest.contracts.configRevision !== digest(canonicalJson(definition.contracts ?? {}))
    contractsChanged =
      contracts !== null &&
      (!manifest.contracts ||
        canonicalJson(contracts) !==
          canonicalJson(JSON.parse(await readBaseline(manifest.contracts.path))))
    const routes = documents.map((document) => document.route)
    const redirects = projectRedirects(
      documents,
      definition.redirects,
      definition.editions,
      definition.dimensions,
      definition.urls,
    )
    currentPresentation = presentationRevision(
      definition.site,
      redirects,
      definition.dimensions,
      definition.editions,
      pageTitles(current),
      definition.urls,
      definition.dimensionDeclarations,
    )
    const basePath = siteBasePath(
      definition.site?.url === undefined ? undefined : siteRoot(definition.site.url),
    )
    removed = removedRoutes(manifest, { routes, redirects, basePath })
  } catch (error) {
    if (options.against) throw error
    const fallback = await files({
      reason: "The current project does not compile, so impact is attributed by file.",
      diagnostic:
        error instanceof DocsError
          ? error.diagnostic()
          : { code: "DOCS_COMMAND_FAILED", message: String(error) },
    })
    return {
      ...fallback,
      coverage: "conservative" as const,
      recommendation: "rebuild-all" as const,
    }
  }
  // Skip reading the previous shards only after comparing the freshly compiled facts and provenance.
  if (
    !changes.length &&
    !options.against &&
    !changedReceipts.length &&
    !contractsChanged &&
    !contractPolicyChanged &&
    !removed.length &&
    !navigationOrderChanged &&
    currentPresentation === manifest.snapshot.presentationRevision &&
    encodeSemanticShards(after, { digest }).pointer.revision === manifest.semantic.revision
  )
    return {
      ...base,
      mode: "semantic" as const,
      coverage: "complete" as const,
      recommendation: environmentChanged ? ("rebuild-all" as const) : ("none" as const),
      changes: [],
      documents: [],
      dependants: [],
      entities: {},
      relations: [],
      evidence: [],
      sourceAssets: [],
      sourceReceipts: [],
      contractsChanged,
      contractPolicyChanged,
      navigation: false,
      removedRoutes: [],
      shardsRead: 0,
      presentationChanged: undefined,
    }
  const diff = diffSemanticIndexes(
    await semantic.loadAll(),
    after,
    changes.map((change) => change.path),
  )
  const navigation = diff.navigation || navigationOrderChanged
  const role = (path: string) => (Object.hasOwn(roles, path) ? roles[path] : undefined)
  // Facts are compared exactly; only output the semantic model does not describe (styles, renderer) is attributed by role.
  const rendering = changes.some((change) =>
    ["toolchain", "projection"].includes(role(change.path) ?? ""),
  )
  const touched = new Set([
    ...diff.documents.flatMap((document) => document.causes),
    ...Object.values(diff.entities)
      .flat()
      .flatMap((entity) => entity.causes),
    ...diff.relations.flatMap((edge) => edge.causes),
    ...diff.evidence.flatMap((item) => item.causes),
  ])
  const pinned = manifest.snapshot.presentationRevision
  const presentationChanged = pinned !== undefined && currentPresentation !== pinned
  const rebuildAll =
    pinned === undefined ||
    presentationChanged ||
    rendering ||
    environmentChanged ||
    webEnvironmentUnchecked ||
    navigation
  return {
    ...base,
    mode: "semantic" as const,
    coverage:
      pinned === undefined || webEnvironmentUnchecked
        ? ("conservative" as const)
        : ("complete" as const),
    ...(pinned === undefined || sourceAssetLinksUnchecked
      ? {
          unchecked: [
            ...(base.unchecked ?? []),
            ...(pinned === undefined ? ["site configuration in the older baseline"] : []),
            ...(sourceAssetLinksUnchecked ? ["Source asset links in the older baseline"] : []),
          ],
        }
      : {}),
    ...(presentationChanged && { presentationChanged: true }),
    recommendation: rebuildAll
      ? ("rebuild-all" as const)
      : contractsChanged ||
          contractPolicyChanged ||
          changedReceipts.length ||
          diff.documents.length ||
          Object.keys(diff.entities).length ||
          diff.relations.length ||
          diff.evidence.length
        ? ("rebuild-affected" as const)
        : ("none" as const),
    changes: changes
      .sort((left, right) => (left.path < right.path ? -1 : 1))
      .map((change) => ({
        ...change,
        attribution:
          role(change.path) ?? (touched.has(change.path) ? "dependants" : "no-semantic-change"),
      })),
    ...diff,
    navigation,
    ...(assetDependants.length > 0 && { assetDependants }),
    contractsChanged,
    contractPolicyChanged,
    sourceAssets: changedAssets,
    sourceReceipts: changedReceipts,
    removedRoutes: removed,
    shardsRead: semantic.loaded().length,
  }
}

type Report = Awaited<ReturnType<typeof impact>>
export const impactSections = [
  "changes",
  "documents",
  "entities",
  "relations",
  "evidence",
  "dependants",
  "externalReferences",
  "assetDependants",
  "sourceAssets",
  "sourceReceipts",
  "removedRoutes",
  "unchecked",
] as const
export type ImpactSection = (typeof impactSections)[number]

/** Read a bounded part of the current impact report. Both source and findings must agree on continuation. */
export async function impactPage(
  root: string,
  {
    section,
    limit = 25,
    cursor,
    ...options
  }: ImpactOptions & {
    section: ImpactSection
    limit?: number
    cursor?: string
  },
) {
  const report = await impact(root, options)
  const reportRevision = digest(canonicalJson(report))
  const scope = digest(canonicalJson([reportRevision, section]))
  const invalid = () =>
    new DocsError("DOCS_IMPACT_CURSOR", "Invalid or stale impact cursor. Restart the report.", {
      field: "input.cursor",
    })
  const offset = chunkOffset(cursor, scope, invalid)
  const { baseline, current, mode, coverage, recommendation, environmentChanged, shardsRead } =
    report
  const semantic = report.mode === "semantic" ? report : undefined
  const entities: Record<string, readonly (string | SemanticDiff["entities"][string][number])[]> =
    report.entities
  const rows = {
    changes: report.changes,
    documents: report.documents,
    entities:
      section === "entities"
        ? Object.entries(entities).flatMap(([type, group]) =>
            group.map((item) =>
              typeof item === "string" ? { type, variant: item } : { type, ...item },
            ),
          )
        : [],
    relations: semantic?.relations ?? [],
    evidence: semantic?.evidence ?? [],
    dependants: semantic?.dependants ?? [],
    externalReferences: semantic?.externalReferences ?? [],
    assetDependants: report.assetDependants ?? [],
    sourceAssets: semantic?.sourceAssets ?? [],
    sourceReceipts: semantic?.sourceReceipts ?? [],
    removedRoutes: semantic?.removedRoutes ?? [],
    unchecked: report.unchecked ?? [],
  }[section]
  if (offset > 0 && offset >= rows.length) throw invalid()
  const end = Math.min(rows.length, offset + limit)
  const summary = semantic
    ? {
        navigation: semantic.navigation,
        contractsChanged: semantic.contractsChanged,
        ...(semantic.contractPolicyChanged !== undefined && {
          contractPolicyChanged: semantic.contractPolicyChanged,
        }),
        ...(semantic.presentationChanged !== undefined && {
          presentationChanged: semantic.presentationChanged,
        }),
      }
    : "fallback" in report
      ? { fallback: report.fallback }
      : {}
  return {
    baseline,
    current,
    mode,
    coverage,
    recommendation,
    shardsRead,
    ...summary,
    ...(environmentChanged !== undefined && { environmentChanged }),
    reportRevision,
    section,
    total: rows.length,
    items: rows.slice(offset, end),
    ...(end < rows.length && { nextCursor: scope + ":" + end }),
  }
}

const cell = (text: string) => text.replaceAll("|", "\\|")

/** A readable impact report for people and CI summaries. Agents should read the JSON report instead. */
export function impactMarkdown(report: Report) {
  const lines = ["## Documentation impact", ""]
  const against =
    "directory" in report.baseline && report.baseline.directory
      ? ` against \`${report.baseline.directory}\``
      : ""
  lines.push(
    `Mode \`${report.mode}\`${against}: coverage **${report.coverage}**, recommendation **${report.recommendation}**.`,
    "",
  )
  lines.push(`Current source snapshot \`${report.current}\`.`, "")
  if (report.baseline.inventoryRevision)
    lines.push(`Baseline inventory \`${report.baseline.inventoryRevision}\`.`, "")
  if (report.environmentChanged) lines.push("Declared project environment inputs changed.", "")
  if (report.mode === "semantic" && report.presentationChanged)
    lines.push("Site configuration changed, so the site needs a full rebuild.", "")
  if (report.mode === "semantic" && report.navigation)
    lines.push("Published navigation changed. Rebuild the site to update it.", "")
  if ("removedRoutes" in report && report.removedRoutes.length)
    lines.push(
      "**URLs that would break.** These were published before and " +
        "are now neither a page nor a redirect. Add redirects at their previous locations. If the mount changed, configure the redirects on the host for the former path.",
      "",
      ...report.removedRoutes.map((route) => `- \`${route}\``),
      "",
    )
  if (!report.documents.length) lines.push("No documentation content changed.", "")
  else {
    lines.push("| Page | Edition | Sections | Caused by |", "| --- | --- | --- | --- |")
    for (const document of report.documents) {
      const edition =
        Object.entries(document.context)
          .map(([key, value]) => `${key}=${value}`)
          .join(", ") || "—"
      const sections = document.sections.map((section) =>
        typeof section === "string"
          ? section
          : section.change === "modified"
            ? section.id
            : `${section.id} (${section.change})`,
      )
      lines.push(
        `| ${cell(document.title ?? document.entity)} \`${document.route ?? ""}\` | ${edition} | ${sections.join(", ") || "—"} | ${document.causes.map((cause) => `\`${cause}\``).join(", ") || "project code"} |`,
      )
    }
    lines.push("")
  }
  if (report.mode === "semantic" && report.dependants?.length) {
    lines.push(
      "Document dependency changes:",
      "",
      ...report.dependants.map(
        (item) =>
          `- \`${item.document}\` depends on ${item.causes.map((id) => `\`${id}\``).join(", ")}`,
      ),
      "",
    )
  }
  if (report.mode === "semantic" && report.contractPolicyChanged)
    lines.push("Documentation contract configuration changed.", "")
  if (report.mode === "semantic" && report.contractsChanged)
    lines.push("The published documentation contract report would change.", "")
  if (report.mode === "semantic" && report.sourceReceipts?.length)
    lines.push(
      "Changed source receipts:",
      "",
      ...report.sourceReceipts.map((id) => `- \`${id}\``),
      "",
    )
  if (report.mode === "semantic" && report.sourceAssets?.length)
    lines.push(
      "Changed source assets:",
      "",
      ...report.sourceAssets.map((path) => `- \`${path}\``),
      "",
    )
  if ("assetDependants" in report && report.assetDependants?.length) {
    lines.push(
      "Pages that link to changed public assets:",
      "",
      ...report.assetDependants.flatMap((asset) =>
        asset.documents.map(
          (document) =>
            `- \`${asset.path}\` (${asset.change}): \`${document.route}\` (${document.sections.join(", ")})`,
        ),
      ),
      "",
    )
  }
  const facts = Object.entries(report.entities).flatMap(([type, list]) =>
    (list as (string | { variant: string; change: string })[])
      .map((item) =>
        typeof item === "string" ? `\`${item}\`` : `\`${item.variant}\` ${item.change}`,
      )
      .map((text) => `- ${type}: ${text}`),
  )
  if (report.mode === "semantic" && report.relations?.length)
    lines.push(
      "Changed relations:",
      "",
      ...report.relations.map((edge) => `- \`${edge.id}\` ${edge.change}`),
      "",
    )
  if (report.mode === "semantic" && report.evidence?.length)
    lines.push(`Changed evidence for ${report.evidence.length} entities or relations.`, "")
  if (facts.length) lines.push("Changed facts:", "", ...facts, "")
  if ("unchecked" in report && report.unchecked?.length)
    lines.push(
      `Not checked: ${report.unchecked.map((item) => (item.includes(" ") ? item : `\`${item}\``)).join(", ")}.`,
      "",
    )
  if ("fallback" in report && report.fallback)
    lines.push(
      `Fell back to file attribution: ${(report.fallback as { reason: string }).reason}`,
      "",
    )
  return lines.join("\n")
}
