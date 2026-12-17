import type { SourceDiagnostic } from "@docs-sdk-dev/core/sources"
import { defineSource, type SourceContext, type SourceOutput } from "@docs-sdk-dev/core/sources"
import { createHash } from "node:crypto"
import { createRequire } from "node:module"
import {
  canonicalJson,
  DocsError,
  isSourceAssetPath,
  type DefinedExample,
  type EntityInput,
  type ExampleVerification,
  type ReadSource,
} from "@docs-sdk-dev/core"

const validatorVersion = (createRequire(import.meta.url)("../package.json") as { version: string })
  .version

type Fields = Record<string, unknown>
const record = (value: unknown): value is Fields =>
  !!value && typeof value === "object" && !Array.isArray(value)
const strings = (value: unknown): value is Record<string, string> =>
  record(value) && Object.values(value).every((v) => typeof v === "string")
const digest = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value)
const hash = (text: string) => createHash("sha256").update(text).digest("hex")
const key = (id: string, context: Record<string, string>) => canonicalJson([id, context])
const checks = ["types", "build", "render"] as const
type Outcome = "passed" | "failed" | "skipped"
const outcome = (value: unknown): value is Outcome =>
  value === "passed" || value === "failed" || value === "skipped"
interface Declaration {
  id: string
  context: Record<string, string>
  source: string
  export: string
  framework: string
  verify: ExampleVerification
}

/** Import an explicitly saved local verifier report using only input bytes supplied by the build host. */
export function exampleVerificationSource(options: {
  report: string
  examples: readonly DefinedExample[]
}) {
  const { report } = options
  function invalid(message: string): never {
    throw new DocsError("DOCS_EXAMPLE_EVIDENCE", message, { source: report })
  }
  if (!isSourceAssetPath(report)) invalid("Expected a project-relative verification report path.")
  const declarations = new Map<string, Declaration>()
  for (const { example } of options.examples) {
    for (const variant of example.variants ?? [example]) {
      const context = variant.context ?? {}
      const id = key(example.id, context)
      if (declarations.has(id)) invalid("Duplicate declared example variant: " + id)
      declarations.set(id, {
        id: example.id,
        context,
        source: variant.source,
        export: variant.export ?? "default",
        framework: variant.framework ?? "solid",
        verify: variant.verify ?? example.verify ?? {},
      })
    }
  }
  const source = defineSource<never>({
    sourceId: "example-verification:" + report,
    implementationRevision: "1",
    async load({ files, read, snapshotRevisionWith }) {
      const members = files.filter((path) => path !== report).sort()
      try {
        return await collect(read, members, files.includes(report), snapshotRevisionWith)
      } catch (error) {
        if (!(error instanceof DocsError) || error.code !== "DOCS_EXAMPLE_EVIDENCE") throw error
        const result = await collect(read, members, false, snapshotRevisionWith)
        return {
          ...result,
          diagnostics: [
            { code: error.code, severity: "warning", source: report, message: error.message },
          ],
        }
      }
    },
  })
  async function collect(
    read: ReadSource,
    members: string[],
    hasReport: boolean,
    snapshotRevisionWith: SourceContext["snapshotRevisionWith"],
  ): Promise<Omit<SourceOutput<never>, "records">> {
    const diagnostics: SourceDiagnostic[] = []
    const entries = new Map<string, Fields>()
    const evidenceFile = hasReport ? await read(report) : undefined
    let reportDigest: string | undefined
    let adapter: { id: string; version: string } | undefined
    let software: Record<string, string> | undefined
    let stale: string | undefined
    if (evidenceFile) {
      reportDigest = hash(evidenceFile.text)
      if (reportDigest !== evidenceFile.revision)
        invalid("Captured report bytes differ from their digest.")
      let raw: unknown
      try {
        raw = JSON.parse(evidenceFile.text)
      } catch {
        return invalid("Expected JSON output from docs verify-examples.")
      }
      if (
        !record(raw) ||
        raw.schemaVersion !== 1 ||
        !digest(raw.snapshotRevision) ||
        !digest(raw.environmentDigest) ||
        !strings(raw.inputs) ||
        !Object.values(raw.inputs).every(digest) ||
        !record(raw.validator) ||
        raw.validator.id !== "docs-sdk/verify-examples" ||
        typeof raw.validator.version !== "string" ||
        !raw.validator.version ||
        !strings(raw.software) ||
        !Object.keys(raw.software).length ||
        !Object.values(raw.software).every(Boolean) ||
        !Array.isArray(raw.examples)
      )
        invalid(
          "Expected a versioned verification report with captured inputs and toolchain evidence.",
        )
      adapter = { id: raw.validator.id, version: raw.validator.version }
      software = raw.software
      const inputs = raw.inputs
      if (adapter.version !== validatorVersion)
        stale = "The installed example validator version changed."
      else if (
        canonicalJson(
          Object.keys(inputs)
            .filter((file) => file !== report)
            .sort(),
        ) !== canonicalJson(members)
      )
        stale = "Captured project file membership changed."
      else if (snapshotRevisionWith?.(report, inputs[report]) !== raw.snapshotRevision)
        stale = "Captured verification snapshot or project environment changed."
      else
        for (const path of members) {
          if ((await read(path)).revision !== inputs[path]) {
            stale = "Captured verification input changed: " + path
            break
          }
        }
      const environments: string[] = []
      let target: { platform: string; arch: string } | undefined
      for (const row of raw.examples) {
        if (!record(row) || typeof row.id !== "string" || !strings(row.context))
          invalid("Invalid example identity in verification report.")
        if (
          !strings(row.environment) ||
          !row.environment.platform ||
          !row.environment.arch ||
          row.environment.node !== software.node ||
          hash(canonicalJson(row.environment)) !== row.environmentDigest
        )
          invalid("Invalid example verification environment.")
        const { platform, arch } = row.environment
        if (target && (target.platform !== platform || target.arch !== arch))
          invalid("Report contains mismatched execution platforms.")
        target = { platform, arch }
        environments.push(row.environmentDigest as string)
        const identity = key(row.id, row.context)
        if (entries.has(identity)) invalid("Duplicate verified example variant: " + identity)
        if (!declarations.has(identity))
          diagnostics.push({
            code: "DOCS_EXAMPLE_VERIFICATION_UNDECLARED",
            severity: "warning",
            source: report,
            message: "No declaration for verification row " + identity,
          })
        entries.set(identity, row)
      }
      if (
        target &&
        hash(canonicalJson({ ...target, software, environments })) !== raw.environmentDigest
      )
        invalid("Invalid verification report environment digest.")
    }
    if (stale || !evidenceFile)
      diagnostics.push({
        code: stale ? "DOCS_EXAMPLE_VERIFICATION_STALE" : "DOCS_EXAMPLE_VERIFICATION_MISSING",
        severity: "warning",
        source: report,
        message: stale ?? "No saved verification report is present.",
      })
    const entities: EntityInput[] = []
    for (const [identity, decl] of declarations) {
      const row = entries.get(identity)
      const requested = checks.filter((k) => decl.verify[k] === true)
      const observed: { kind: string; status: Outcome; detail?: string }[] = []
      let reason: string | undefined
      if (!stale && evidenceFile && requested.length) {
        if (
          !row ||
          row.source !== decl.source ||
          row.export !== decl.export ||
          row.framework !== decl.framework ||
          !record(row.verify) ||
          canonicalJson(row.verify) !== canonicalJson(decl.verify)
        )
          reason = "Report row differs from the declared example."
        else if (!members.includes(decl.source) || !Array.isArray(row.checks))
          reason = "Missing captured source or check environment."
        else {
          for (const kind of requested) {
            const matches = (row.checks as unknown[]).filter(
              (check): check is Fields => record(check) && check.kind === kind,
            )
            const item = matches[0]
            if (matches.length !== 1 || typeof item?.detail !== "string" || !outcome(item.status)) {
              reason = "Missing or ambiguous result for " + kind + "."
              break
            }
            observed.push({
              kind,
              status: item.status,
              ...(typeof item.detail === "string" && { detail: item.detail }),
            })
          }
        }
      }
      if (reason)
        diagnostics.push({
          code: "DOCS_EXAMPLE_VERIFICATION_UNVERIFIED",
          severity: "warning",
          source: report,
          message: identity + ": " + reason,
        })
      const provenance = []
      if (members.includes(decl.source))
        provenance.push({ source: decl.source, revision: (await read(decl.source)).revision })
      if (reportDigest) provenance.push({ source: report, revision: reportDigest })
      const verified =
        !stale && !reason && observed.length > 0 && row && adapter && software && reportDigest
      const status = !verified
        ? stale
          ? "stale"
          : "unverified"
        : observed.some((c) => c.status === "failed")
          ? "failed"
          : observed.some((c) => c.status === "skipped")
            ? "unverified"
            : "passed"
      entities.push({
        id: "example:" + decl.id,
        type: "example",
        context: decl.context,
        provenance,
        data: {
          entry: decl.source,
          export: decl.export,
          framework: decl.framework,
          verify: decl.verify,
          status,
          checks: verified ? observed : [],
          ...(verified && {
            adapter,
            verification: {
              kind: "local",
              manifest: report,
              reportDigest,
              software,
              environmentDigest: row.environmentDigest as string,
            },
          }),
        },
      })
    }
    return { facts: entities, diagnostics }
  }
  return source
}
