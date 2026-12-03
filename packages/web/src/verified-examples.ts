import type { ExampleVerificationSummary } from "@docs-sdk-dev/core"
import { fill, labelsFor } from "./labels.js"
import type { ExampleStatusProps } from "./theme.js"

export type ExampleOutcome = ExampleVerificationSummary["status"]
export type VerifiedExampleLabel =
  | "exampleVerified"
  | "exampleVerificationFailed"
  | "exampleVerificationStale"
  | "exampleUnverified"
  | "exampleChecks"
  | "exampleSoftware"
  | "checkTypes"
  | "checkBuild"
  | "checkRender"

/** Options shared by the Solid and React verified examples plugins. */
export interface VerifiedExamplesOptions {
  /**
   * The outcomes readers see. Defaults to `["passed"]`, so only examples a verifier confirmed get a badge; add
   * `"failed"`, `"stale"` or `"unverified"` to show those too.
   */
  show?: readonly ExampleOutcome[]
  /** Replacements for the badge text, by locale or language. */
  labels?: Record<string, Partial<Record<VerifiedExampleLabel, string>>>
}

/** The outcome across an example's variants: one failure fails it, and every variant must pass for it to pass. */
export function exampleOutcome(
  verifications: readonly ExampleVerificationSummary[],
): ExampleOutcome {
  const has = (status: ExampleOutcome) => verifications.some((item) => item.status === status)
  return has("failed")
    ? "failed"
    : has("stale")
      ? "stale"
      : has("unverified")
        ? "unverified"
        : "passed"
}

/**
 * The text of an example's badge: its outcome, the badge title, and a detail line that names the checks and the
 * software versions they ran with. Undefined when the options hide that outcome.
 */
export function exampleStatusText(
  props: ExampleStatusProps,
  options: VerifiedExamplesOptions = {},
): { outcome: ExampleOutcome; title: string; detail?: string } | undefined {
  const outcome = exampleOutcome(props.verifications)
  if (!(options.show ?? ["passed"]).includes(outcome)) return undefined
  const labels = labelsFor(
    props.locale,
    options.labels as Record<string, Record<string, string>> | undefined,
  )
  const title = {
    passed: labels.exampleVerified,
    failed: labels.exampleVerificationFailed,
    stale: labels.exampleVerificationStale,
    unverified: labels.exampleUnverified,
  }[outcome]
  const names: Record<string, string> = {
    types: labels.checkTypes,
    build: labels.checkBuild,
    render: labels.checkRender,
  }
  const kinds = [
    ...new Set(props.verifications.flatMap((item) => item.checks.map((check) => check.kind))),
  ]
  const software = new Map<string, string>()
  for (const item of props.verifications)
    for (const [name, version] of Object.entries(item.software ?? {})) software.set(name, version)
  const details = [
    kinds.length > 0 &&
      fill(labels.exampleChecks, { checks: kinds.map((kind) => names[kind] ?? kind).join(", ") }),
    software.size > 0 &&
      fill(labels.exampleSoftware, {
        software: [...software].map(([name, version]) => `${name} ${version}`).join(", "),
      }),
  ].filter((item): item is string => !!item)
  return { outcome, title, ...(details.length > 0 && { detail: details.join(" · ") }) }
}
