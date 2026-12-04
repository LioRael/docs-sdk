import { resolve } from "node:path"
import {
  buildSemanticIndex,
  canonicalJson,
  DocsError,
  filterDerivations,
  type DerivationFilter,
  type DerivationOptions,
  type SemanticDiagnostic,
  type DerivationRow,
} from "@docs-sdk-dev/core"
import { derivationLockFile, formatDerivationLock, readDerivationLock } from "./derivation-lock.js"
import {
  capture,
  captureExpected,
  digest,
  loadProject,
  project,
  projectPath,
  type Snapshot,
} from "./project.js"
import { createSource, replaceSource, withSourceLock } from "./source-write.js"

export type DerivationSelection = Omit<DerivationFilter, "status">

type Row = DerivationRow
export interface DerivationReportOptions extends DerivationFilter {
  expectedSnapshot?: string
  requireCurrent?: boolean
}

export function projectDerivationOptions(
  snapshot?: Snapshot,
  definition?: Pick<DerivationOptions, "dimensions" | "dimensionDeclarations" | "editions">,
): Omit<DerivationOptions, "filter"> {
  return {
    dimensions: definition?.dimensions,
    dimensionDeclarations: definition?.dimensionDeclarations,
    editions: definition?.editions,
    acknowledgements: snapshot && readDerivationLock(snapshot).acknowledgements,
  }
}

async function inspect(root: string, expectedSnapshot?: string) {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  const { index, diagnostics, derivations } = buildSemanticIndex(documents, {
    digest,
    registry: definition.registry,
    entities: definition.entities,
    relations: definition.relations,
    derivations: projectDerivationOptions(snapshot, definition),
  })
  const unique = new Map<string, SemanticDiagnostic>()
  for (const diagnostic of [...diagnostics, ...(derivations?.diagnostics ?? [])])
    unique.set(canonicalJson(diagnostic), diagnostic)
  const endpoints = new Map(
    index.entities.flatMap((entity) =>
      entity.variants.map(
        (variant) =>
          [
            variant.variantId,
            {
              document: entity.id,
              variantId: variant.variantId,
              context: variant.context,
              domain: "content",
            },
          ] as const,
      ),
    ),
  )
  return { snapshot, rows: derivations?.rows ?? [], diagnostics: [...unique.values()], endpoints }
}

function sourceReview(rows: readonly Row[]) {
  return Buffer.from(
    digest(
      canonicalJson(
        rows.map(({ target, source }) => [
          target.variantId,
          source.variantId,
          source.domain,
          source.revision,
        ]),
      ),
    ),
    "hex",
  ).toString("base64url")
}

function selectedDiagnostics(
  state: Awaited<ReturnType<typeof inspect>>,
  selection: DerivationSelection,
  rows: readonly Row[],
) {
  const targets = new Set(rows.map(({ target }) => target.variantId))
  return state.diagnostics.filter((diagnostic) => {
    const target = diagnostic.entity && state.endpoints.get(diagnostic.entity)
    if (!target) return true
    const { source, ...targetSelection } = selection
    return (
      (!source || targets.has(target.variantId)) &&
      filterDerivations([{ source: target, target, status: "untracked" }], targetSelection).rows
        .length > 0
    )
  })
}

/** Discover and locate derivations without changing project state. */
export async function reportDerivations(
  root: string,
  { expectedSnapshot, requireCurrent, status, ...selection }: DerivationReportOptions = {},
) {
  const state = await inspect(root, expectedSnapshot)
  const selected = filterDerivations(state.rows, selection, { transitive: true })
  const { rows, summary } = status ? filterDerivations(selected.rows, { status }) : selected
  const diagnostics = selectedDiagnostics(state, selection, selected.rows)
  return {
    snapshotRevision: state.snapshot.revision,
    sourceReview: sourceReview(selected.rows),
    rows,
    summary,
    diagnostics,
    ...(requireCurrent && {
      status:
        diagnostics.length ||
        summary.missing ||
        summary.untracked ||
        summary.stale ||
        summary.unverifiable
          ? ("fail" as const)
          : ("pass" as const),
    }),
  }
}

function snapshotWithoutAcknowledgements(snapshot: Snapshot) {
  return digest(
    canonicalJson([
      [...snapshot.files]
        .filter(([path]) => path !== derivationLockFile)
        .map(([path, { revision }]) => [path, revision]),
      snapshot.environment?.revision,
    ]),
  )
}

function candidateLock(snapshot: Snapshot, rows: readonly Row[]) {
  const previous = readDerivationLock(snapshot).acknowledgements
  const next = new Map(Object.entries(previous))
  for (const { target, source } of rows)
    next.set(target.variantId, {
      ...next.get(target.variantId),
      [source.variantId]: {
        variant: source.variantId,
        domain: source.domain,
        version: 1,
        revision: source.revision!,
      },
    })
  return formatDerivationLock(Object.fromEntries(next))
}

interface Review {
  schemaVersion: 1
  selection: DerivationSelection
  snapshotRevision: string
  reviewedRevisions: string
  previousLock?: string
  candidateLock: string
}

function parseReview(token: string): Review {
  const invalid = () =>
    new DocsError(
      "DOCS_DERIVATION_REVIEW",
      "Expected a derivation confirmation token from a reviewed plan.",
    )
  let review
  try {
    review = JSON.parse(Buffer.from(token, "base64url").toString("utf8"))
  } catch {
    throw invalid()
  }
  const hash = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value)
  if (
    review?.schemaVersion !== 1 ||
    !review.selection ||
    typeof review.selection !== "object" ||
    !hash(review.snapshotRevision) ||
    !hash(review.reviewedRevisions) ||
    !hash(review.candidateLock) ||
    (review.previousLock !== undefined && !hash(review.previousLock))
  )
    throw invalid()
  const { document, scope, dimension, source, context } = review.selection
  if (
    (document !== undefined &&
      typeof document !== "string" &&
      (!Array.isArray(document) ||
        !document.length ||
        document.some((id) => typeof id !== "string" || !id))) ||
    [scope, dimension, source].some((value) => value !== undefined && typeof value !== "string") ||
    (context !== undefined &&
      (!context ||
        typeof context !== "object" ||
        Array.isArray(context) ||
        Object.values(context).some((value) => typeof value !== "string")))
  )
    throw invalid()
  return { ...review, selection: { document, scope, dimension, source, context } }
}

function reviewable(state: Awaited<ReturnType<typeof inspect>>, selection: DerivationSelection) {
  const selected = filterDerivations(state.rows, selection, { transitive: true }).rows
  const targets = new Set(selected.map(({ target }) => target.variantId))
  const diagnostic = state.diagnostics.find(
    ({ severity, entity }) => severity === "error" || (entity && targets.has(entity)),
  )
  if (diagnostic)
    throw new DocsError(diagnostic.code, diagnostic.message, {
      source: diagnostic.source,
      document: diagnostic.entity,
    })
  return selected.filter(
    (row) => row.target.revision !== undefined && row.source.revision !== undefined,
  )
}

function reviewedRevisions(rows: readonly Row[]) {
  return digest(canonicalJson(rows.map(({ source, target }) => [source, target])))
}

/** Prepare a review of exact source and target revisions. No acknowledgement is written here. */
export async function planDerivationConfirmation(
  root: string,
  {
    expectedSnapshot,
    sourceReview: expectedSources,
    ...selection
  }: DerivationSelection & { expectedSnapshot?: string; sourceReview?: string } = {},
) {
  const state = await inspect(root, expectedSnapshot)
  const { snapshot } = state
  if (
    expectedSources !== undefined &&
    expectedSources !==
      sourceReview(filterDerivations(state.rows, selection, { transitive: true }).rows)
  )
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "A source changed during review or the selection changed. Read and review the current sources.",
    )
  const rows = reviewable(state, selection)
  const pending = rows.filter((row) => row.status !== "current")
  if (!pending.length) return { snapshotRevision: snapshot.revision, rows: pending }
  const review: Review = {
    schemaVersion: 1,
    selection,
    snapshotRevision: snapshotWithoutAcknowledgements(snapshot),
    reviewedRevisions: reviewedRevisions(rows),
    previousLock: snapshot.files.get(derivationLockFile)?.revision,
    candidateLock: digest(candidateLock(snapshot, rows)),
  }
  return {
    snapshotRevision: snapshot.revision,
    rows: pending,
    review: Buffer.from(canonicalJson(review)).toString("base64url"),
  }
}

/** Explicitly acknowledge the reviewed sources. Recheck authored files and provider outputs under the project write lock. */
export async function confirmDerivations(root: string, token: string) {
  const request = parseReview(token)
  const stale = () =>
    new DocsError(
      "DOCS_PLAN_STALE",
      "Source, target, or acknowledgement state changed after review. Review a new derivation plan.",
    )
  return withSourceLock(root, async () => {
    const state = await inspect(root)
    const { snapshot } = state
    if (snapshotWithoutAcknowledgements(snapshot) !== request.snapshotRevision) throw stale()
    const before = snapshot.files.get(derivationLockFile)?.revision
    if (before !== request.previousLock && before !== request.candidateLock) throw stale()
    const rows = reviewable(state, request.selection)
    if (!rows.length || reviewedRevisions(rows) !== request.reviewedRevisions) throw stale()
    const candidate = candidateLock(snapshot, rows)
    if (digest(candidate) !== request.candidateLock) throw stale()
    if ((await capture(root)).revision !== snapshot.revision) throw stale()
    if (before === request.candidateLock)
      return { status: "already_current" as const, applied: false }
    if (before) {
      const path = await projectPath(root, derivationLockFile)
      await replaceSource(path, derivationLockFile, before, candidate)
    } else {
      try {
        await createSource(resolve(root, derivationLockFile), candidate)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") throw stale()
        throw error
      }
    }
    return { status: "applied" as const, applied: true, file: derivationLockFile }
  })
}
