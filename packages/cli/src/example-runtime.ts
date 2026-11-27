import { createHash } from "node:crypto"
import { posix } from "node:path"
import { DocsError, type ContentProvider, type ReadSource } from "@docs-sdk-dev/core"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value)
const stringMap = (value: unknown): value is Record<string, string> => record(value) && Object.values(value).every(item => typeof item === "string")

/** Consume the source and verification evidence of a trusted Example Runtime v1 snapshot. */
export function exampleRuntimeProvider(manifestPath: string, expectedDigest: string): ContentProvider {
  return { id: "example-runtime:" + manifestPath, revision: "v1:" + expectedDigest, async collect(read: ReadSource) {
    const invalid = (source: string, reason: string): never => { throw new DocsError("DOCS_EXAMPLE_EVIDENCE", reason, { source }) }
    const manifest = await read(manifestPath)
    if (digest(manifest.text) !== expectedDigest) return invalid(manifestPath, "The snapshot manifest differs from its trusted digest.")
    const metadata: unknown = JSON.parse(manifest.text)
    if (!record(metadata) || metadata.format !== 1 || typeof metadata.id !== "string" || typeof metadata.revision !== "string"
      || !Array.isArray(metadata.files) || !record(metadata.target) || !stringMap(metadata.adapter))
      return invalid(manifestPath, "Invalid Example Runtime snapshot manifest.")
    const files = metadata.files
    async function load(name: string) {
      const path = posix.join(posix.dirname(manifestPath), name)
      const entries = files.filter(file => record(file) && file.path === name)
      const { text } = await read(path)
      const sha256 = digest(text)
      if (entries.length !== 1 || entries[0].bytes !== Buffer.byteLength(text) || entries[0].sha256 !== sha256)
        return invalid(path, "Snapshot evidence differs from its indexed bytes.")
      return { value: JSON.parse(text) as unknown, provenance: { source: path, revision: sha256 } }
    }
    const definition = await load("example.json"), report = await load("evidence/report.json")
    const example = definition.value, evidence = report.value
    if (!record(example) || example.id !== metadata.id || example.revision !== metadata.revision || typeof example.title !== "string"
      || typeof example.entry !== "string" || !stringMap(example.files) || !Object.hasOwn(example.files, example.entry))
      return invalid(definition.provenance.source, "The example identity, revision or source entry differs from the snapshot.")
    if (!record(evidence) || !record(evidence.observation) || evidence.observation.exampleId !== metadata.id
      || evidence.observation.revision !== metadata.revision || !["passed", "failed", "unverified"].includes(String(evidence.status))
      || !Array.isArray(evidence.checks) || !evidence.checks.every(check => record(check) && typeof check.kind === "string"
        && ["passed", "failed", "skipped"].includes(String(check.status))))
      return invalid(report.provenance.source, "Invalid verification report or mismatched example revision.")
    const checks = evidence.checks.map(check => ({ kind: check.kind, status: check.status }))
    return { entities: [{ id: "example:" + metadata.id, type: "example", data: { title: example.title, entry: example.entry,
      files: example.files, revision: metadata.revision, target: metadata.target, adapter: metadata.adapter, status: evidence.status, checks },
      provenance: [{ source: manifestPath, revision: expectedDigest }, definition.provenance, report.provenance] }] }
  } }
}
