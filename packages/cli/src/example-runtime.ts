import { createHash } from "node:crypto"
import { posix } from "node:path"
import { canonicalJson, DocsError, type ContentProvider, type ReadSource } from "@docs-sdk-dev/core"

import { evidenceEnvironmentPayload } from "@docs-sdk-dev/reader/evidence"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
const stringMap = (value: unknown): value is Record<string, string> =>
  record(value) && Object.values(value).every((item) => typeof item === "string")

/** Consume the source and verification evidence of a trusted Example Runtime v1 snapshot. */
export function exampleRuntimeProvider(
  manifestPath: string,
  expectedDigest: string,
): ContentProvider {
  async function collect(read: ReadSource) {
    const invalid = (source: string, reason: string): never => {
      throw new DocsError("DOCS_EXAMPLE_EVIDENCE", reason, { source })
    }
    function decode(text: string, source: string): unknown {
      try {
        return JSON.parse(text)
      } catch {
        return invalid(source, "Expected valid JSON in the snapshot.")
      }
    }
    const manifest = await read(manifestPath)
    if (digest(manifest.text) !== expectedDigest)
      return invalid(manifestPath, "The snapshot manifest differs from its trusted digest.")
    const metadata = decode(manifest.text, manifestPath)
    if (
      !record(metadata) ||
      metadata.format !== 1 ||
      typeof metadata.id !== "string" ||
      typeof metadata.revision !== "string" ||
      !Array.isArray(metadata.files) ||
      !record(metadata.target) ||
      !stringMap(metadata.adapter)
    )
      return invalid(manifestPath, "Invalid Example Runtime snapshot manifest.")
    const files = metadata.files
    async function load(name: string) {
      const path = posix.join(posix.dirname(manifestPath), name)
      const entries = files.filter((file) => record(file) && file.path === name)
      const { text } = await read(path)
      const sha256 = digest(text)
      if (
        entries.length !== 1 ||
        entries[0].bytes !== Buffer.byteLength(text) ||
        entries[0].sha256 !== sha256
      )
        return invalid(path, "Snapshot evidence differs from its indexed bytes.")
      return { value: decode(text, path), provenance: { source: path, revision: sha256 } }
    }
    const definition = await load("example.json"),
      report = await load("evidence/report.json")
    const example = definition.value,
      evidence = report.value
    if (
      !record(example) ||
      example.id !== metadata.id ||
      example.revision !== metadata.revision ||
      typeof example.title !== "string" ||
      typeof example.entry !== "string" ||
      !stringMap(example.files) ||
      !Object.hasOwn(example.files, example.entry)
    )
      return invalid(
        definition.provenance.source,
        "The example identity, revision or source entry differs from the snapshot.",
      )
    if (
      !record(evidence) ||
      !record(evidence.observation) ||
      evidence.observation.exampleId !== metadata.id ||
      evidence.observation.revision !== metadata.revision ||
      !["passed", "failed", "unverified"].includes(String(evidence.status)) ||
      !Array.isArray(evidence.checks) ||
      !evidence.checks.every(
        (check) =>
          record(check) &&
          typeof check.kind === "string" &&
          ["passed", "failed", "skipped"].includes(String(check.status)),
      )
    )
      return invalid(
        report.provenance.source,
        "Invalid verification report or mismatched example revision.",
      )
    const checks = evidence.checks.map((check) => ({ kind: check.kind, status: check.status }))
    const verification =
      stringMap(metadata.dependencies) &&
      Object.keys(metadata.dependencies).length &&
      stringMap(metadata.toolchain) &&
      Object.keys(metadata.toolchain).length &&
      record(metadata.lockfile) &&
      typeof metadata.lockfile.sha256 === "string" &&
      /^[a-f0-9]{64}$/.test(metadata.lockfile.sha256)
        ? {
            manifest: manifestPath,
            reportDigest: report.provenance.revision,
            software: metadata.dependencies,
            environmentDigest: digest(
              evidenceEnvironmentPayload(
                metadata.target,
                metadata.toolchain,
                metadata.lockfile.sha256,
              ),
            ),
          }
        : undefined
    return {
      recordFactRevisions: true,
      entities: [
        {
          id: "example:" + metadata.id,
          type: "example",
          data: {
            title: example.title,
            entry: example.entry,
            files: example.files,
            revision: metadata.revision,
            target: metadata.target,
            adapter: metadata.adapter,
            status: evidence.status,
            checks,
            ...(verification && { verification }),
          },
          provenance: [
            { source: manifestPath, revision: expectedDigest },
            definition.provenance,
            report.provenance,
          ],
        },
      ],
    }
  }
  return {
    id: "example-runtime:" + manifestPath,
    revision: "v1:" + expectedDigest,
    declaration: { outputs: ["entities"], entityTypes: ["example"], runtime: "node" },
    collect,
  }
}

/** Capture the three documentation inputs from an already running, host-owned session. */
export async function captureExampleRuntimeEvidence(session: {
  verify(): Promise<unknown>
  snapshot(): Promise<{ manifest: object; files: readonly { path: string; content: Uint8Array }[] }>
}) {
  const verification = await session.verify()
  const snapshot = await session.snapshot()
  const manifest = JSON.stringify(snapshot.manifest, null, 2) + "\n"
  const manifestDigest = digest(manifest)
  const files = new Map([["manifest.json", manifest]])
  for (const path of ["example.json", "evidence/report.json"]) {
    const matches = snapshot.files.filter((file) => file.path === path)
    if (matches.length !== 1)
      throw new DocsError("DOCS_EXAMPLE_EVIDENCE", "Expected exactly one snapshot file.", {
        source: path,
      })
    const bytes = matches[0]!.content
    const text = Buffer.from(bytes).toString("utf8")
    if (!Buffer.from(text).equals(bytes))
      throw new DocsError("DOCS_EXAMPLE_EVIDENCE", "Expected UTF-8 snapshot evidence.", {
        source: path,
      })
    files.set(path, text)
  }
  await exampleRuntimeProvider("manifest.json", manifestDigest).collect(async (path) => {
    const text = files.get(path)!
    return { text, revision: digest(text) }
  })
  if (canonicalJson(verification) !== canonicalJson(JSON.parse(files.get("evidence/report.json")!)))
    throw new DocsError(
      "DOCS_EXAMPLE_EVIDENCE",
      "The snapshot report differs from the session verification.",
      { source: "evidence/report.json" },
    )
  return { manifestDigest, files }
}
