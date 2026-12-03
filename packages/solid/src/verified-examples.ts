import { dynamic, type JSX } from "@solidjs/web"
import type { ExampleVerificationSummary } from "@docs-sdk-dev/core"
import { fill, labelsFor } from "@docs-sdk-dev/web/labels"
import type { SolidDocsTheme } from "./theme.js"

type Status = ExampleVerificationSummary["status"]
type LabelName =
  | "exampleVerified"
  | "exampleVerificationFailed"
  | "exampleVerificationStale"
  | "exampleUnverified"
  | "exampleChecks"
  | "exampleSoftware"
  | "checkTypes"
  | "checkBuild"
  | "checkRender"

export interface VerifiedExamplesOptions {
  /**
   * The outcomes readers see. Defaults to `["passed"]`, so only examples a verifier confirmed get a badge; add
   * `"failed"`, `"stale"` or `"unverified"` to show those too.
   */
  show?: readonly Status[]
  /** Replacements for the badge text, by locale or language. */
  labels?: Record<string, Partial<Record<LabelName, string>>>
}

const element = (tag: string, props: Record<string, unknown>) => dynamic(() => tag)(props as never)

/** The outcome across an example's variants: one failure fails it, and every variant must pass for it to pass. */
export function exampleOutcome(verifications: readonly ExampleVerificationSummary[]): Status {
  const has = (status: Status) => verifications.some((item) => item.status === status)
  return has("failed")
    ? "failed"
    : has("stale")
      ? "stale"
      : has("unverified")
        ? "unverified"
        : "passed"
}

/**
 * A badge after each example a verifier checked, naming the checks and the exact software versions they ran with.
 * The default theme shows none; compose this into a project theme with `docs verify-examples` reports in the build:
 * `defineTheme({ extends: verifiedExamplesTheme() })`.
 */
export function verifiedExamplesTheme(options: VerifiedExamplesOptions = {}): SolidDocsTheme {
  const show = new Set<Status>(options.show ?? ["passed"])
  return {
    ExampleStatus: (props) => {
      const outcome = exampleOutcome(props.verifications)
      if (!show.has(outcome)) return null as unknown as JSX.Element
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
        for (const [name, version] of Object.entries(item.software ?? {}))
          software.set(name, version)
      const details = [
        kinds.length > 0 &&
          fill(labels.exampleChecks, {
            checks: kinds.map((kind) => names[kind] ?? kind).join(", "),
          }),
        software.size > 0 &&
          fill(labels.exampleSoftware, {
            software: [...software].map(([name, version]) => `${name} ${version}`).join(", "),
          }),
      ].filter((item): item is string => !!item)
      return element("p", {
        class: "docs-example-status",
        "data-status": outcome,
        "data-docs-example-status": props.example,
        children: [
          element("span", { class: "docs-example-badge", children: title }),
          details.length > 0 &&
            element("span", { class: "docs-example-detail", children: details.join(" · ") }),
        ],
      })
    },
  }
}
