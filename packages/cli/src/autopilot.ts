import { mkdtemp, readFile, realpath, rm } from "node:fs/promises"
import { join } from "node:path"
import type { InsightReport } from "@docs-sdk-dev/core/insights"
import {
  captureExpected,
  editSnapshotInputs,
  materializeSnapshot,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import { snapshotSelection } from "@docs-sdk-dev/node/internal/project-inputs"
import { documentationReview } from "./maintenance.js"
import { gitBaseline } from "./git-baseline.js"
import { localPath } from "./project-context.js"
import { analyzePages, matchChanges, type Finding, type Candidate } from "./autopilot-analysis.js"
import { compareCode } from "./autopilot-git.js"
import { checkCode, saveRun, type Run } from "./autopilot-store.js"
import {
  editable,
  invalid,
  readConfig,
  runDirectory,
  stale,
  type AutopilotConfig,
} from "./autopilot-config.js"
import { parseProposal, propose, runCommand, type Proposal } from "./autopilot-agent.js"

export interface RunInput {
  expectedSnapshot?: string
  since?: string
  code?: string[]
  against?: string
  baselinePin?: string
  insights?: string
  request?: string
  agent?: boolean
  proposal?: Proposal
  allowExecute?: boolean
  examples?: boolean
}

type Analysis = Awaited<ReturnType<typeof analyzePages>>

function mergeProposal(
  config: AutopilotConfig,
  snapshot: Snapshot,
  analysis: Analysis,
  proposal: Proposal,
) {
  const { draft } = analysis
  const groups = new Map<string, Proposal["edits"]>()
  for (const edit of proposal.edits) {
    if (!editable(config, edit.file) || !edit.reason.trim())
      invalid("Choose an editable Markdown file and explain the edit.", edit.file)
    const group = groups.get(edit.file) ?? []
    group.push(edit)
    groups.set(edit.file, group)
  }
  for (const [file, edits] of groups) {
    const source = draft.read(file)
    if (source === undefined) {
      const edit = edits[0]!
      if (
        snapshot.files.has(file) ||
        edits.length !== 1 ||
        edit.find ||
        !edit.replace.trim() ||
        !file.endsWith(".md")
      )
        invalid("Only new .md files can use an empty search string.", file)
      draft.propose(file, edit.replace, edit.reason)
      continue
    }
    const matches = edits
      .map((edit) => {
        const start = source.indexOf(edit.find)
        if (!edit.find || start < 0 || start !== source.lastIndexOf(edit.find))
          invalid("Each edit must match exactly once.", file)
        return { ...edit, start }
      })
      .sort((a, b) => b.start - a.start)
    let end = source.length
    let candidate = source
    for (const { start, find, replace, reason } of matches) {
      if (start + find.length > end) invalid("Overlapping edits.", file)
      candidate = candidate.slice(0, start) + replace + candidate.slice(start + find.length)
      end = start
      draft.propose(file, candidate, reason)
    }
    if (!candidate.trim()) invalid("Autopilot cannot remove a whole page.", file)
  }
  for (const message of proposal.questions ?? [])
    analysis.findings.push({ kind: "question", severity: "warning", message })
}

async function extraChecks(
  root: string,
  candidate: Snapshot,
  config: AutopilotConfig,
  checks: Run["checks"],
  signal?: AbortSignal,
) {
  const directory = await mkdtemp(join(await runDirectory(root, true), "checks-"))
  try {
    await materializeSnapshot(directory, candidate, root)
    for (const [index, command] of (config.checks ?? []).entries()) {
      const name = "Project check " + (index + 1)
      try {
        const timeout = AbortSignal.timeout(180_000)
        await runCommand(directory, command, signal ? AbortSignal.any([timeout, signal]) : timeout)
        checks.push({ name, status: "pass" })
      } catch (error) {
        signal?.throwIfAborted()
        checks.push({
          name,
          status: "fail",
          detail: error instanceof Error ? error.message : "Project check failed.",
        })
        break
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

async function inspectFeedback(root: string, path: string, findings: Finding[]) {
  const { execute } = await import("./operations.js")
  const input: unknown = JSON.parse(
    await readFile(await localPath(await realpath(root), path), "utf8"),
  )
  const response = await execute(root, { operation: "docs.insights", input }, ["read"], false)
  if (response.status !== "ok")
    invalid(response.diagnostics[0]?.message ?? "Invalid insights batch.", path)
  const { buildRevision, tasks, dataset } = response.result as InsightReport
  for (const { action, reason, count, target } of tasks)
    findings.push({
      kind: "feedback",
      severity: "warning",
      target,
      code: reason,
      message: action + " (" + reason + ", " + count + ")",
    })
  return { buildRevision, dataset }
}

function candidateSnapshot(snapshot: Snapshot, files: Candidate[]) {
  return files.length
    ? editSnapshotInputs(
        snapshot,
        files.map(({ file, after }) => [file, after]),
      )
    : snapshot
}

export async function runAutopilot(root: string, input: RunInput, signal?: AbortSignal) {
  if (input.agent && input.proposal) invalid("Use one proposal source per run.")
  if (input.examples && !input.allowExecute)
    invalid("Use --allow-execute to run the project's example checks.")
  const { config, revision } = await readConfig(root)
  if (config.mode === "markdown" && (input.against || input.examples || input.insights))
    invalid("Publication, insights and example checks require sdk mode.")
  if (!!input.against !== !!input.baselinePin)
    invalid("Supply both a publication path and its baseline pin.")
  const snapshot = await captureExpected(root, input.expectedSnapshot)
  const analysis = await analyzePages(root, snapshot, config, true)
  const { findings, pages, draft, documents } = analysis
  const checks: Run["checks"] = []
  const changes: Run["changes"] = []
  const comparisons: Run["comparisons"] = []
  const repositories = input.code ?? (input.since ? ["."] : [])
  for (const repo of new Set(repositories)) {
    const result = await compareCode(root, repo, input.since, config, signal)
    comparisons.push(result.comparison)
    changes.push(...result.changes)
  }
  matchChanges(changes, analysis)
  if (input.request) findings.push({ kind: "request", severity: "info", message: input.request })
  const feedback = input.insights
    ? await inspectFeedback(root, input.insights, findings)
    : undefined
  let baseline: Run["baseline"]
  let against = input.against
  let baselinePin = input.baselinePin
  if (!against && input.since && config.mode === "sdk" && repositories.includes(".")) {
    const git = await gitBaseline(root, input.since, snapshot)
    against = git.against
    baselinePin = git.baselinePin
    if (!against)
      checks.push({ name: "Semantic comparison", status: "skipped", detail: git.reason })
  }
  if (against && baselinePin) {
    const report = await documentationReview(root, {
      against,
      baselinePin,
      gate: "report",
      expectedSnapshot: snapshot.revision,
    })
    baseline = {
      buildRevision: report.impact.baseline.buildRevision,
      coverage: report.impact.coverage,
      inventoryRevision: baselinePin,
    }
    for (const task of report.tasks) {
      if (task.action === "repair-contract") continue
      findings.push({
        kind: "impact",
        target: task.target,
        severity: task.action === "restore-route" ? "warning" : "info",
        code: task.action,
        message: [
          task.action,
          ...(task.sectionIds ?? []),
          ...(task.changedSources ?? []),
          ...(task.dependencyCauses ?? []),
        ].join(" "),
      })
    }
    checks.push({ name: "Semantic comparison", status: "pass", detail: report.impact.coverage })
  }
  if (input.examples) {
    const { verifyDeclaredExamples } = await import("./verify-examples.js")
    const result = await verifyDeclaredExamples(root, { allowExecute: true }, signal)
    checks.push({
      name: "Current examples",
      status:
        result.status === "not-requested" ? "skipped" : result.status === "pass" ? "pass" : "fail",
      detail: result.examples.length + " examples",
    })
    for (const example of result.examples)
      for (const check of example.checks)
        if (check.status !== "passed")
          findings.push({
            kind: "example",
            severity: "error",
            target: example.id,
            message: check.kind + " " + check.status,
          })
  }
  signal?.throwIfAborted()
  const defaults = new Map(draft.files)
  const count = findings.length
  const initial = checks.length
  let agent: Run["agent"]
  let files: Candidate[] = []
  let candidate = snapshot
  let retry: Finding[] = []
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (input.agent || input.proposal) {
      if (!analysis.agentAllowed)
        invalid("Repair project or access diagnostics before proposing edits.")
      let proposal: Proposal
      if (input.agent) {
        const result = await propose(
          root,
          config,
          {
            request: input.request,
            include: config.include,
            ignore: config.ignore,
            changes,
            findings: findings.filter((item) => !item.file || pages.has(item.file)),
            feedback,
            pages: Object.fromEntries([...pages.keys()].map((file) => [file, draft.read(file)!])),
            ...(attempt > 1 && {
              retry: "Return a full replacement proposal against the original inputs.",
              failedChecks: retry,
            }),
          },
          signal,
        )
        proposal = result.proposal
        agent = {
          ...result.usage,
          bytes: result.usage.bytes + (agent?.bytes ?? 0),
          summary: proposal.summary,
          attempts: attempt,
          ...(result.usage.tokens !== undefined && {
            tokens: result.usage.tokens + (agent?.tokens ?? 0),
          }),
        }
      } else proposal = parseProposal(input.proposal)
      mergeProposal(config, snapshot, analysis, proposal)
      if (!input.agent && proposal.summary)
        findings.push({ kind: "request", severity: "info", message: proposal.summary })
    }
    files = [...draft.files.values()]
    if (files.some((item) => item.before === null)) {
      const selection = await snapshotSelection(root)
      for (const item of files)
        if (selection && !selection.includes(item.file))
          invalid("Add this directory to docs.inputs.json before creating a page.", item.file)
    }
    candidate = candidateSnapshot(snapshot, files)
    const verified = files.length ? await analyzePages(root, candidate, config, false) : analysis
    const errors = verified.findings.filter(
      (item) => item.severity === "error" && item.kind !== "example",
    )
    checks.push({
      name: config.mode === "sdk" ? "SDK diagnostics" : "Markdown links",
      status: errors.length ? "fail" : "pass",
      detail: errors.length + " errors",
    })
    if (files.length) {
      for (const file of files)
        if (!verified.pages.has(file.file))
          invalid("The candidate is not an editable page.", file.file)
      for (const item of verified.findings)
        if (!findings.some((prev) => prev.message === item.message && prev.file === item.file))
          findings.push(item)
    }
    if (config.checks?.length) {
      if (!input.allowExecute)
        checks.push({
          name: "Project checks",
          status: "skipped",
          detail: "Review configured commands, then use --allow-execute.",
        })
      else if (!errors.length) await extraChecks(root, candidate, config, checks, signal)
    }
    if (
      !input.agent ||
      attempt === 2 ||
      !files.length ||
      !checks.slice(initial).some((c) => c.status === "fail")
    )
      break
    retry = [
      ...errors,
      ...checks
        .slice(initial)
        .filter((c) => c.status === "fail")
        .map((c): Finding => ({
          kind: "diagnostic",
          severity: "error",
          message: c.name + " " + c.detail,
        })),
    ]
    checks.length = initial
    findings.length = count
    draft.files.clear()
    for (const [name, entry] of defaults) draft.files.set(name, entry)
  }
  await captureExpected(root, snapshot.revision)
  if ((await readConfig(root)).revision !== revision) stale("Settings changed during this run.")
  await checkCode(root, comparisons, config)
  signal?.throwIfAborted()
  const failed = checks.some(
    (c) => c.status === "fail" || (c.status === "skipped" && c.name === "Project checks"),
  )
  return saveRun(root, {
    schemaVersion: 1,
    mode: config.mode,
    at: new Date().toISOString(),
    request: input.request,
    status: failed ? "fail" : files.length ? "ready" : findings.length ? "review" : "clear",
    snapshot: snapshot.revision,
    candidateSnapshot: candidate.revision,
    configRevision: revision,
    documents,
    pages: pages.size,
    comparisons,
    changes,
    findings,
    checks,
    files,
    baseline,
    feedback,
    agent,
  })
}
