import type { RetrievalDataset } from "@docs-sdk-dev/core"

export interface AutopilotCodeChange {
  repository: string
  file: string
  line: number
  kind: "version" | "engine" | "declaration" | "endpoint"
  name: string
  before?: string
  after?: string
}
export interface AutopilotComparison {
  repository: string
  base: string
  revision: string
  files: string[]
}

export interface AutopilotFinding {
  kind:
    | "contract"
    | "translation"
    | "diagnostic"
    | "impact"
    | "coverage"
    | "reference"
    | "feedback"
    | "request"
    | "example"
    | "link"
    | "question"
  severity: "error" | "warning" | "info"
  message: string
  file?: string
  line?: number
  target?: string
  code?: string
  change?: number
}

export interface AutopilotCandidate {
  file: string
  before: string | null
  after: string
  reasons: string[]
}

export interface AutopilotRun {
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
  comparisons: AutopilotComparison[]
  changes: AutopilotCodeChange[]
  findings: AutopilotFinding[]
  files: AutopilotCandidate[]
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

export interface AutopilotReview extends AutopilotRun {
  review: string
  state: "planned" | "pending" | "applied" | "reverted"
}

export type AutopilotSummary = Pick<
  AutopilotReview,
  "review" | "at" | "status" | "state" | "documents" | "request"
> & { findings: number; files: number }
