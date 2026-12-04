import { localeDimension } from "@docs-sdk-dev/reader"
import { createDimensionRegistry } from "@docs-sdk-dev/reader"
import {
  buildSemanticIndex,
  canonicalJson,
  DocsError,
  documentEntityId,
  editionPolicy,
  isDocsError,
  translationReport,
  variantId,
} from "@docs-sdk-dev/core"
import { checkContracts } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { assetFiles, checkSite } from "./web.js"
import { gitBaseline } from "./git-baseline.js"
import { impact } from "./impact.js"
import { chunkOffset } from "./read-chunk.js"
import { captureExpected, digest, loadProject, project } from "@docs-sdk-dev/node/internal/project"

import { compileProjectNavigation } from "@docs-sdk-dev/node/internal/access-publication"

export interface CheckOptions {
  base?: string
  changed?: boolean
  expectedSnapshot?: string
  against?: string
  baselinePin?: string
}

/**
 * Check documentation contracts against the current project, without building the site. With `changed`, only the
 * entities whose facts changed since the last build are checked, from the semantic impact report (so a newly added
 * prop is included), plus the translations of documents it reaches. If impact cannot compare facts, every entity is
 * checked rather than guessed at.
 */
export async function check(
  root: string,
  options: CheckOptions = {},
  onImpact?: (report: Awaited<ReturnType<typeof impact>>) => void,
) {
  let { against, baselinePin } = options
  if (
    options.base !== undefined &&
    (!options.base || !options.changed || against !== undefined || baselinePin !== undefined)
  )
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Supply a Git base with changed checks only, without a publication baseline.",
      { field: "input.base" },
    )
  if ((against === undefined) !== (baselinePin === undefined))
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Supply both the publication directory and its inventory digest.",
      { field: against === undefined ? "input.against" : "input.baselinePin" },
    )
  const snapshot = await captureExpected(root, options.expectedSnapshot)
  const git = options.base && (await gitBaseline(root, options.base, snapshot))
  if (git && git.against) ({ against, baselinePin } = git)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  checkSite(
    documents,
    definition.redirects,
    assetFiles(snapshot, definition.providerAssets),
    definition,
  )
  const { index, diagnostics } = buildSemanticIndex(documents, {
    digest,
    registry: definition.registry,
    relations: definition.relations,
    entities: definition.entities,
  })
  if (diagnostics.length)
    throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, {
      source: diagnostics[0]!.source,
    })
  compileProjectNavigation(definition, documents, index, snapshot)
  const reader = createSemanticReader(index)
  const contractOptions = {
    config: definition.contracts,
    additionalContracts: definition.contractRules,
  }
  const contracts = checkContracts(index, reader, contractOptions)

  let only: Set<string> | undefined
  let affected: string[] | undefined
  let baseline: Awaited<ReturnType<typeof impact>>["baseline"] | undefined
  let scope: { mode: "all" | "changed"; reason?: string; changes?: number; entities?: number } = {
    mode: "all",
  }
  const customRules = !!definition.contractRules?.length
  if ((options.changed || against !== undefined) && customRules)
    scope.reason = "Project contract rules can inspect the full graph."
  if (git && git.reason) scope.reason = git.reason
  else if (against !== undefined || (options.changed && !customRules)) {
    // Compare the graph that will be checked, including results from live providers.
    const previous = await impact(
      root,
      { against, baselinePin },
      { snapshot, definition, documents, index, contracts },
    ).catch((error) => {
      if (
        against !== undefined ||
        !isDocsError(error) ||
        (error.code !== "DOCS_BUILD_MISSING" && error.code !== "DOCS_SNAPSHOT_MISSING")
      )
        throw error
    })
    if (previous) onImpact?.(previous)
    baseline = previous?.baseline
    if (previous)
      affected = [
        ...new Set([
          ...previous.documents.map((item) => item.variant),
          ...(previous.mode === "semantic" ? previous.dependants.map((item) => item.document) : []),
        ]),
      ].sort()
    if (!previous) scope.reason = "No usable publication baseline. Every entity is checked."
    else if (previous.mode !== "semantic")
      scope.reason = "Impact could not compare facts, so every entity is checked."
    else if (previous.contractPolicyChanged !== false)
      scope.reason = previous.contractPolicyChanged
        ? "Documentation contract configuration changed."
        : "The published build did not record its contract configuration."
    else if (!customRules) {
      // The semantic diff already compares the current sources with the build, including facts that are new.
      only = new Set([
        ...previous.documents.map((document) => document.variant),
        ...previous.dependants.map((item) => item.document),
        ...Object.values(previous.entities)
          .flat()
          .map((entity) => entity.variant),
      ])
      for (const edge of previous.relations) {
        for (const id of [edge.source, edge.target])
          for (const variant of reader.entity(id)?.variants ?? []) only.add(variant.variantId)
      }
      const changedEvidence = new Set(
        previous.evidence.filter((item) => item.kind === "entity").map((item) => item.id),
      )
      for (const variant of changedEvidence) only.add(variant)
      if (changedEvidence.size)
        for (const { identity, references } of documents) {
          // A reference revision includes provenance even when the provider's facts stay the same.
          const affected = references?.some((reference) => {
            if (!reference.revision) return false
            const target = reader.resolve(reference.object, identity.dimensions)
            return target.status === "exact" && changedEvidence.has(target.value.variantId)
          })
          if (affected) only.add(variantId(documentEntityId(identity), identity.dimensions))
        }
      scope = { mode: "changed", changes: previous.changes.length, entities: only.size }
    }
  }
  if (only) {
    // A source edition's change makes its translations stale, though their own files did not change.
    for (const entity of index.entities)
      if (
        entity.type === "document" &&
        entity.variants.some((variant) => only!.has(variant.variantId))
      )
        for (const variant of entity.variants)
          if ((variant.data as { translation?: unknown }).translation) only.add(variant.variantId)
    scope.entities = only.size
    affected = [
      ...new Set([...(affected ?? []), ...[...only].filter((id) => id.startsWith("document:"))]),
    ].sort()
  }
  return {
    snapshotRevision: snapshot.revision,
    ...(git && git.commit && { baseCommit: git.commit }),
    ...(baseline && { baseline }),
    ...(affected && { affected }),
    scope,
    ...(only ? checkContracts(index, reader, { ...contractOptions, only }) : contracts),
  }
}

/** Page through one contract report, even when providers can change without moving the source snapshot. */
export async function checkPage(
  root: string,
  { limit = 25, cursor, ...options }: CheckOptions & { limit?: number; cursor?: string },
) {
  const report = await check(root, options)
  const reportRevision = digest(canonicalJson([options.changed === true, report]))
  const invalid = () =>
    new DocsError(
      "DOCS_CHECK_CURSOR",
      "Invalid or stale contract findings cursor. Restart the check.",
      { field: "input.cursor" },
    )
  const offset = chunkOffset(cursor, reportRevision, invalid)
  const { findings, ...summary } = report
  if (offset > 0 && offset >= findings.length) throw invalid()
  const end = Math.min(findings.length, offset + limit)
  return {
    ...summary,
    reportRevision,
    total: findings.length,
    findings: findings.slice(offset, end),
    ...(end < findings.length && { nextCursor: `${reportRevision}:${end}` }),
  }
}

export interface TranslationOptions {
  expectedSnapshot?: string
  scope?: string
  locale?: string
  version?: string
}

/** Check the current authored revisions of translations without publishing the project. */
export async function translations(
  root: string,
  { expectedSnapshot, ...filter }: TranslationOptions = {},
) {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  const { index, diagnostics } = buildSemanticIndex(documents, {
    digest,
    registry: definition.registry,
    relations: definition.relations,
    entities: definition.entities,
  })
  if (diagnostics.length)
    throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, {
      source: diagnostics[0]!.source,
    })
  const policy = editionPolicy(definition.editions)
  const declarations = [
    ...(definition.dimensionDeclarations ?? []),
    ...documents.flatMap((page) => page.dimensionDeclarations ?? []),
  ]
  const localeKey = localeDimension(policy)
  const scoped = declarations.some(
    (item) => item.owner.kind !== "project" && item.definitions[localeKey]?.default,
  )
    ? createDimensionRegistry(documents, declarations)
    : undefined
  return {
    snapshotRevision: snapshot.revision,
    ...translationReport(
      index,
      policy,
      filter,
      scoped &&
        ((scope, id) =>
          scoped
            .definitions({ scope, id })
            .find((axis) => axis.name === localeKey && axis.kind === "edition" && axis.default)),
    ),
  }
}

/** Read a page of translations while keeping the filters and checked report attached to its continuation. */
export async function translationsPage(
  root: string,
  { limit = 25, cursor, ...options }: TranslationOptions & { limit?: number; cursor?: string },
) {
  const report = await translations(root, options)
  const reportRevision = digest(
    canonicalJson([options.scope, options.locale, options.version, report]),
  )
  const invalid = () =>
    new DocsError(
      "DOCS_TRANSLATIONS_CURSOR",
      "Invalid or stale translations cursor. Restart the report.",
      { field: "input.cursor" },
    )
  const offset = chunkOffset(cursor, reportRevision, invalid)
  const { rows, ...summary } = report
  if (offset > 0 && offset >= rows.length) throw invalid()
  const end = Math.min(rows.length, offset + limit)
  return {
    ...summary,
    reportRevision,
    total: rows.length,
    rows: rows.slice(offset, end),
    ...(end < rows.length && { nextCursor: reportRevision + ":" + end }),
  }
}
