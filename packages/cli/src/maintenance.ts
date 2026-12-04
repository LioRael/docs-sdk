import { DocsError, type ContractFinding } from "@docs-sdk-dev/core"
import { captureExpected } from "@docs-sdk-dev/node/internal/project"
import { check, type CheckOptions } from "./check.js"
import { impact, impactMarkdown } from "./impact.js"

export interface DocumentationReviewOptions {
  against: string
  baselinePin: string
  expectedSnapshot?: string
  gate?: "report" | "errors" | "strict"
}

type ImpactReport = Awaited<ReturnType<typeof impact>>
type TaskAction = "restore-route" | "review-document" | "repair-contract"

export interface MaintenanceTask {
  action: TaskAction
  target: string
  sectionIds?: readonly string[]
  changedSources?: readonly string[]
  dependencyCauses?: readonly string[]
  finding?: ContractFinding
}

/** A read-only review of one source snapshot against a pinned publication. */
export async function documentationReview(root: string, options: DocumentationReviewOptions) {
  const { gate = "errors", ...baseline } = options
  let report: ImpactReport | undefined
  const contracts = await check(root, baseline satisfies CheckOptions, (value) => {
    report = value
  })
  if (report?.mode !== "semantic")
    throw new DocsError("DOCS_SNAPSHOT_MISSING", "Review requires a semantic publication baseline.")
  const semantic = report
  const tasks = new Map<string, MaintenanceTask>()
  for (const item of semantic.documents) {
    tasks.set("review:" + item.variant, {
      action: "review-document",
      target: item.variant,
      sectionIds: item.sections.map(({ id }) => id),
      changedSources: item.causes,
    })
  }
  for (const item of semantic.dependants) {
    tasks.set("review:" + item.document, {
      ...tasks.get("review:" + item.document),
      action: "review-document",
      target: item.document,
      dependencyCauses: item.causes,
    })
  }
  for (const route of semantic.removedRoutes)
    tasks.set("route:" + route, { action: "restore-route", target: route })
  const contractTasks = contracts.findings
    .filter((finding) => !finding.waived)
    .map((finding): MaintenanceTask => ({
      action: "repair-contract",
      target: finding.entity,
      finding,
    }))
  const reasons: string[] = []
  if (gate !== "report" && contracts.summary.errors) reasons.push("contract-errors")
  if (gate === "strict") {
    if (contracts.summary.warnings) reasons.push("contract-warnings")
    if (semantic.removedRoutes.length) reasons.push("removed-routes")
    if (semantic.coverage !== "complete") reasons.push("conservative-impact")
  }
  await captureExpected(root, contracts.snapshotRevision)
  return {
    schemaVersion: 1 as const,
    status: reasons.length ? ("fail" as const) : ("pass" as const),
    gate: { policy: gate, reasons },
    snapshotRevision: contracts.snapshotRevision,
    impact: semantic,
    contracts,
    tasks: [...tasks.values(), ...contractTasks],
  }
}

export function documentationReviewMarkdown(
  report: Awaited<ReturnType<typeof documentationReview>>,
) {
  const { gate, status, contracts, tasks } = report
  return [
    impactMarkdown(report.impact),
    "### Documentation quality gate",
    "",
    "Policy `" + gate.policy + "`, status **" + status + "**.",
    "",
    contracts.summary.errors + " contract errors, " + contracts.summary.warnings + " warnings.",
    "",
    tasks.length + " maintenance tasks. Open the JSON report for task identities and evidence.",
    "",
    ...gate.reasons.map((reason) => "- `" + reason + "`"),
    "",
  ].join("\n")
}
