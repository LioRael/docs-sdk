import type { openPinnedReader } from "./document-reader.js"
import { createSemanticLoader } from "./reader.js"
import type { SourceReceipt } from "./publication.js"
import { canonicalJson, type Context, type EntityVariant } from "./semantic.js"
import type { Provenance } from "./model.js"

/** Hash this canonical UTF-8 payload with SHA-256 to match the recorded Example Runtime environment. */
export function evidenceEnvironmentPayload(
  target: Record<string, unknown>,
  toolchain: Record<string, string>,
  lockfileSha256: string,
) {
  return canonicalJson({ target, toolchain, lockfile: lockfileSha256 })
}

export interface CheckEnvironment {
  /** Exact versions recorded by the verifier. */
  software: Record<string, string>
  validator: { id: string; version: string }
  environmentDigest: string
}

export interface FactCheckReceipt extends CheckEnvironment {
  entity: string
  variant: string
  revision: string
  check: string
  outcome: "passed" | "failed" | "skipped"
  source: string
  implementationRevision: string
  report: { source: string; revision: string }
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
const digest = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value)
const versions = (value: unknown): value is Record<string, string> =>
  object(value) &&
  Object.keys(value).length > 0 &&
  Object.values(value).every((v) => typeof v === "string" && !!v)

/** Reuse one recorded check only for the exact fact, installed versions, validator and measured environment. */
export function assessFactCheck(
  receipt: FactCheckReceipt,
  current: { entity: string; variant: EntityVariant } & CheckEnvironment,
) {
  const stale = []
  if (current.entity !== receipt.entity || current.variant.variantId !== receipt.variant)
    stale.push("subject")
  if (current.variant.revision !== receipt.revision) stale.push("revision")
  if (
    Object.entries(receipt.software).some(
      ([pkg, version]) =>
        !Object.hasOwn(current.software, pkg) || current.software[pkg] !== version,
    )
  )
    stale.push("software")
  if (canonicalJson(current.validator) !== canonicalJson(receipt.validator)) stale.push("validator")
  if (current.environmentDigest !== receipt.environmentDigest) stale.push("environment")
  return stale.length
    ? { status: "stale" as const, reasons: stale }
    : { status: receipt.outcome === "skipped" ? ("unverified" as const) : receipt.outcome }
}

function exampleChecks(
  entity: string,
  variant: EntityVariant,
  receipts: readonly SourceReceipt[],
): FactCheckReceipt[] {
  const data = variant.data
  if (
    !entity.startsWith("example:") ||
    !object(data) ||
    !object(data.verification) ||
    !object(data.adapter) ||
    !Array.isArray(data.checks)
  )
    return []
  const { environmentDigest, software, reportDigest, manifest } = data.verification
  if (
    !digest(environmentDigest) ||
    !digest(reportDigest) ||
    typeof manifest !== "string" ||
    !versions(software) ||
    typeof data.adapter.id !== "string" ||
    !data.adapter.id ||
    typeof data.adapter.version !== "string" ||
    !data.adapter.version
  )
    return []
  const source = variant.provenance.find((item) => item.source === manifest)
  const local = data.verification.kind === "local"
  if (
    local &&
    (data.adapter.id !== "docs-sdk/verify-examples" || source?.revision !== reportDigest)
  )
    return []
  const receipt = receipts.find((item) =>
    local
      ? item.adapter === "example-verification:" + manifest && item.implementationRevision === "1"
      : item.adapter === "example-runtime:" + manifest &&
        item.implementationRevision === "v1:" + source?.revision,
  )
  if (
    !source ||
    !digest(source.revision) ||
    !receipt?.facts?.some(
      (fact) => fact.variant === variant.variantId && fact.revision === variant.factRevision,
    ) ||
    !variant.provenance.every((item) =>
      receipt.reads.some((input) => input.path === item.source && input.revision === item.revision),
    )
  )
    return []
  const report = variant.provenance.find((item) => item.revision === reportDigest)
  if (!report) return []
  const validator = { id: data.adapter.id, version: data.adapter.version }
  return data.checks.flatMap((check) => {
    if (
      !object(check) ||
      typeof check.kind !== "string" ||
      !["passed", "failed", "skipped"].includes(String(check.status))
    )
      return []
    return [
      {
        entity,
        variant: variant.variantId,
        revision: variant.revision,
        check: check.kind,
        outcome: check.status as FactCheckReceipt["outcome"],
        environmentDigest,
        validator,
        software,
        source: receipt.adapter,
        implementationRevision: receipt.implementationRevision!,
        report: { source: report.source, revision: reportDigest },
      },
    ]
  })
}

export interface FactFinding {
  entity: string
  contract: string
  message: string
  severity: "warning" | "error"
  waived?: string
  evidence: Provenance[]
}

/** Inspect checks recorded by one pinned publication. The reader never invokes a provider or validator. */
export function createEvidenceReader(
  publication: Pick<Awaited<ReturnType<typeof openPinnedReader>>, "manifest" | "readText">,
  facts = publication.manifest.semantic &&
    createSemanticLoader(publication.manifest.semantic, publication.readText),
) {
  const { manifest, readText } = publication
  let report: Promise<{ findings: FactFinding[] }> | undefined
  return async function evidence(
    entity: string,
    context: Context = {},
    options: { contracts?: boolean } = {},
  ) {
    if (!facts) return { status: "not-found" as const }
    const result = await facts.resolve(entity, context)
    if (result.status !== "exact") return result
    const variant = result.value
    const checks = exampleChecks(entity, variant, manifest.sources ?? [])
    const sources = variant.provenance.map((source) => ({
      ...source,
      origin:
        source.evidence === "extracted" && source.extractor && source.revision
          ? ("extracted" as const)
          : entity.startsWith("document:") &&
              object(variant.data) &&
              variant.data.mode === "markdown"
            ? ("authored" as const)
            : source.evidence === "declared" || source.evidence === "inferred"
              ? source.evidence
              : ("unclassified" as const),
    }))
    let findings: FactFinding[] | undefined
    if (options.contracts && manifest.contracts) {
      report ??= readText(manifest.contracts.path)
        .then((text) => JSON.parse(text) as { findings: FactFinding[] })
        .catch((error) => {
          report = undefined
          throw error
        })
      findings = (await report).findings.filter((finding) => finding.entity === variant.variantId)
    }
    return {
      status: "exact" as const,
      entity,
      variant: variant.variantId,
      revision: variant.revision,
      sources,
      checks,
      ...(findings && { findings }),
    }
  }
}
