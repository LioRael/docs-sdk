import type { MetadataDiagnostic } from "./metadata.js"
import type { DiagnosticFix, SourceReceipt, SourceDiagnostic } from "@docs-sdk-dev/reader"
import { DocsError, type Document, type ProjectionLoss, type Provenance } from "./model.js"
import { canonicalJson, type SemanticDiagnostic } from "./semantic.js"
import type { ContractFinding } from "./contracts.js"
import type { Diagnostic as OperationDiagnostic } from "./operations.js"

type Domain = "contract" | "projection" | "source" | "semantic" | "operation" | "metadata"
export interface DocumentationDiagnostic {
  domain: Domain
  code: string
  severity: "info" | "warning" | "error"
  message: string
  location?: {
    source?: string
    document?: string
    section?: string
    entity?: string
    field?: string
    line?: number
    range?: Provenance["range"]
    revision?: string
    dimensions?: Document["identity"]["dimensions"]
  }
  fixes?: readonly DiagnosticFix[]
  related?: readonly Provenance[]
  waived?: string
  detail:
    | ContractFinding
    | ProjectionLoss
    | SourceDiagnostic
    | SemanticDiagnostic
    | OperationDiagnostic
    | MetadataDiagnostic
}

export function contractDiagnostic(finding: ContractFinding): DocumentationDiagnostic {
  const source = finding.evidence[0]
  return {
    domain: "contract",
    code: finding.contract,
    severity: finding.severity,
    message: finding.message,
    location: {
      entity: finding.entity,
      ...(source && {
        source: source.source,
        line: source.range?.start,
        ...(source.range && { range: source.range }),
        revision: source.revision,
      }),
    },
    related: finding.evidence,
    ...(finding.waived && { waived: finding.waived }),
    detail: finding,
  }
}

export function projectionDiagnostic(
  loss: ProjectionLoss,
  document: string,
  section: string,
  dimensions?: Document["identity"]["dimensions"],
  provenance: readonly Provenance[] = [],
): DocumentationDiagnostic {
  const related = provenance.filter(
    (item) =>
      item.source === loss.source &&
      (loss.line === undefined ||
        !item.range ||
        (item.range.start <= loss.line && loss.line <= item.range.end)),
  )
  const source = related[0]
  return {
    domain: "projection",
    code: "DOCS_PROJECTION_LOSS",
    severity: loss.severity,
    message: loss.message,
    location: {
      source: loss.source,
      ...(loss.line !== undefined && { line: loss.line }),
      document,
      section,
      ...(dimensions && Object.keys(dimensions).length && { dimensions }),
      ...(source?.revision && { revision: source.revision }),
      ...(source?.range && { range: source.range }),
    },
    ...(related.length && { related }),
    detail: loss,
  }
}

export function operationDiagnostic(
  problem: OperationDiagnostic | DocsError,
): DocumentationDiagnostic {
  const value = problem instanceof Error ? problem.diagnostic() : problem
  const { code, severity, message, fixes, ...location } = value
  return {
    domain: "operation",
    code,
    severity,
    message,
    location,
    ...(Array.isArray(fixes) && { fixes }),
    detail: value,
  }
}

export function documentationDiagnostics({
  findings = [],
  documents = [],
  sources = [],
  semantic = [],
  errors = [],
}: {
  findings?: readonly ContractFinding[]
  documents?: readonly Document[]
  sources?: readonly SourceReceipt[]
  semantic?: readonly SemanticDiagnostic[]
  errors?: readonly (DocsError | OperationDiagnostic)[]
}): DocumentationDiagnostic[] {
  const values: DocumentationDiagnostic[] = findings.map(contractDiagnostic)
  for (const page of documents)
    for (const section of page.sections)
      for (const artifact of section.artifacts)
        for (const loss of artifact.losses ?? [])
          values.push(
            projectionDiagnostic(
              loss,
              page.key,
              section.id,
              page.identity.dimensions,
              artifact.provenance,
            ),
          )
  for (const source of sources)
    for (const item of source.diagnostics ?? [])
      values.push({
        domain: "source",
        code: item.code,
        severity: item.severity,
        message: item.message,
        location: { source: item.source, line: item.line },
        related: source.reads.map(({ path, ...input }) => ({ source: path, ...input })),
        detail: item,
      })
  for (const item of semantic)
    values.push({
      domain: "semantic",
      code: item.code,
      severity: item.severity,
      message: item.message,
      location: { entity: item.entity, source: item.source },
      detail: item,
    })
  values.push(...errors.map(operationDiagnostic))
  return sortDocumentationDiagnostics(values)
}

export function sortDocumentationDiagnostics(values: readonly DocumentationDiagnostic[]) {
  const order = { error: 0, warning: 1, info: 2 }
  return values
    .map((value) => ({
      value,
      key: canonicalJson([value.location, value.code, value.domain, value.message, value.detail]),
    }))
    .sort(
      (a, b) =>
        order[a.value.severity] - order[b.value.severity] ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
    )
    .map((row) => row.value)
}
