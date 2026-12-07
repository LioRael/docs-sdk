import {
  buildSemanticIndex,
  canonicalJson,
  DocsError,
  documentEntityId,
  isDocsError,
  variantId,
} from "@docs-sdk-dev/core"
import { checkContracts } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { assetFiles, checkSite } from "./web.js"
import { gitBaseline } from "./git-baseline.js"
import { impact } from "./impact.js"
import { chunkOffset } from "./read-chunk.js"
import { captureExpected, digest, loadProject, project } from "@docs-sdk-dev/node/internal/project"

import { projectDerivationOptions } from "@docs-sdk-dev/node/internal/authoring"
import { derivationLockFile } from "@docs-sdk-dev/node/internal/authoring"
import { compileProjectNavigation } from "@docs-sdk-dev/node/internal/publication"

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
 * prop is included), plus the editions that derive from it. If impact cannot compare facts, every entity is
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
    assetFiles(snapshot, definition.sourceAssets),
    definition,
  )
  const { index, diagnostics, derivations } = buildSemanticIndex(documents, {
    digest,
    registry: definition.registry,
    relations: definition.relations,
    entities: definition.entities,
    derivations: projectDerivationOptions(snapshot, definition),
  })
  if (diagnostics.length)
    throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, {
      source: diagnostics[0]!.source,
    })
  compileProjectNavigation(definition, documents, index, snapshot)
  const reader = createSemanticReader(index)
  const contractOptions = {
    config: definition.contracts,
    derivations: derivations?.rows,
    additionalContracts: definition.contractRules,
  }
  const fullContracts = () => checkContracts(index, reader, contractOptions)
  // A standalone check needs the impact graph, not the complete report that review publishes.
  const contracts = onImpact ? fullContracts() : undefined

  let only: Set<string> | undefined
  let acknowledgementsChanged = false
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
    // Compare the graph that will be checked, including results from live Sources.
    const previous = await impact(
      root,
      { against, baselinePin },
      { snapshot, definition, documents, index, contracts: contracts ?? null },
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
    acknowledgementsChanged =
      (previous?.changes.some(({ path }) => path === derivationLockFile) ?? false) ||
      (previous?.mode === "semantic" &&
        against !== undefined &&
        (!contracts || previous.contractsChanged))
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
          // Evidence changes affect provenance and combined variant pins.
          const affected = references?.some((reference) => {
            if (!reference.pin || reference.pin.domain === "fact") return false
            const target = reader.resolve(reference.object, identity.dimensions)
            return target.status === "exact" && changedEvidence.has(target.value.variantId)
          })
          if (affected) only.add(variantId(documentEntityId(identity), identity.dimensions))
        }
      scope = { mode: "changed", changes: previous.changes.length, entities: only.size }
    }
  }
  if (only) {
    // Acknowledgement edits can change the check without changing document facts.
    if (acknowledgementsChanged)
      for (const { target } of contractOptions.derivations ?? [])
        if (target.revision) only.add(target.variantId)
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
    ...(only
      ? checkContracts(index, reader, { ...contractOptions, only })
      : (contracts ?? fullContracts())),
  }
}

/** Page through one contract report, even when Sources can change without moving the source snapshot. */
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
