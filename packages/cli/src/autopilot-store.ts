import { readdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { canonicalJson, DocsError, type RetrievalDataset } from "@docs-sdk-dev/core"
import {
  currentRefactorBytes,
  readRefactorJournal,
  withSourceLock,
  writeRefactor,
} from "@docs-sdk-dev/node/internal/authoring"
import { captureExpected, digest, editSnapshotInputs } from "@docs-sdk-dev/node/internal/project"
import {
  editable,
  invalid,
  optionalBytes,
  readConfig,
  runDirectory,
  stale,
} from "./autopilot-config.js"
import { compareCode, type CodeChange, type Comparison } from "./autopilot-git.js"
import type { Candidate, Finding } from "./autopilot-analysis.js"

export interface Run {
  schemaVersion: 1
  mode: "sdk" | "markdown"
  at: string
  request?: string
  status: "clear" | "review" | "ready" | "fail"
  snapshot: string
  configRevision: string | null
  candidateSnapshot: string
  documents: number
  pages: number
  comparisons: Comparison[]
  changes: CodeChange[]
  findings: Finding[]
  files: Candidate[]
  checks: { name: string; status: "pass" | "fail" | "skipped"; detail?: string }[]
  baseline?: { buildRevision: string; coverage: string; inventoryRevision: string }
  feedback?: { buildRevision: string; dataset: RetrievalDataset }
  agent?: {
    summary: string
    provider: string
    sources: string[]
    omittedPages: number
    bytes: number
    tokens?: number
    attempts: number
  }
}

function reviewId(run: Run) {
  return digest(canonicalJson(["docs-autopilot/v1", run]))
}

export async function saveRun(root: string, run: Run) {
  const review = reviewId(run)
  const directory = await runDirectory(root, true)
  await writeFile(join(directory, review + ".json"), JSON.stringify(run), {
    flag: "wx",
    mode: 0o600,
  })
  return showRun(root, review)
}

export async function showRun(root: string, review: string) {
  if (!/^[a-f0-9]{64}$/.test(review)) invalid("Supply the full Autopilot review ID.")
  const bytes = await optionalBytes(join(await runDirectory(root), review + ".json"))
  if (!bytes) invalid("No Autopilot run found. Run docs autopilot history.")
  const run = JSON.parse(bytes.toString("utf8")) as Run
  if (run?.schemaVersion !== 1 || reviewId(run) !== review)
    stale("The saved run changed. Make a fresh plan.")
  const journal = await readRefactorJournal(root, review)
  return { ...run, review, state: journal?.state ?? ("planned" as const) }
}

export async function runHistory(root: string, limit = 20) {
  const path = await runDirectory(root)
  const entries = await readdir(path).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== "ENOENT") throw err
    return []
  })
  const runs = []
  for (const name of entries) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue
    const { review, at, status, state, documents, request, findings, files } = await showRun(
      root,
      name.slice(0, -5),
    )
    runs.push({
      review,
      at,
      status,
      state,
      documents,
      ...(request && { request }),
      findings: findings.length,
      files: files.length,
    })
  }
  return { runs: runs.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit), total: runs.length }
}

export async function checkCode(
  root: string,
  comparisons: Comparison[],
  config: Awaited<ReturnType<typeof readConfig>>["config"],
) {
  for (const { repository, base, revision } of comparisons) {
    const fresh = await compareCode(
      root,
      repository,
      base === "inventory" ? undefined : base,
      config,
    )
    if (fresh.comparison.revision !== revision)
      stale("Code changed since review. Run Autopilot again.")
  }
}

/** Plans own only Markdown bytes. Replays never invoke the agent or repeat checks with side effects. */
export function applyRun(root: string, review: string, revert = false) {
  return withSourceLock(root, async () => {
    const run = await showRun(root, review)
    if (run.status !== "ready" || !run.files.length)
      invalid("Only a checked run with proposed edits can be applied.")
    const { config, revision } = await readConfig(root)
    if (revision !== run.configRevision || config.mode !== run.mode)
      stale("Autopilot settings changed.")
    const files = run.files.map(({ file, before, after }) => {
      if (!editable(config, file)) invalid("This path is outside the editable documentation.", file)
      return { file, before, after }
    })
    const journal = await readRefactorJournal(root, review)
    if (
      journal &&
      (journal.operation !== "autopilot.apply" ||
        journal.snapshot !== run.snapshot ||
        canonicalJson(journal.files) !== canonicalJson(files))
    )
      throw new DocsError("DOCS_WRITE_CONFLICT", "This journal does not match the reviewed files.")
    const state = revert ? "reverted" : "applied"
    if (journal?.state === state) {
      for (const entry of files)
        if (
          (await currentRefactorBytes(root, entry.file, "authoring")) !==
          (revert ? entry.before : entry.after)
        )
          stale("Files changed after the last write. Inspect the current version first.")
      return { review, status: "already_current" as const, sourceApplied: false }
    }
    if (revert && !journal) invalid("The run has not been applied.")
    if (!revert) await checkCode(root, run.comparisons, config)
    if (journal?.state === "pending") {
      const restored = editSnapshotInputs(
        await captureExpected(root),
        files.map(({ file, before }) => [file, before]),
      )
      if (restored.revision !== run.snapshot)
        stale(
          "Other inputs changed during an interrupted write. Inspect the journal before continuing.",
        )
    } else await captureExpected(root, revert ? run.candidateSnapshot : run.snapshot)
    await writeRefactor(
      root,
      { review, snapshot: run.snapshot, operation: "autopilot.apply", files },
      revert,
      { scope: "authoring", resumePending: true },
    )
    return { review, status: state, sourceApplied: true }
  })
}
