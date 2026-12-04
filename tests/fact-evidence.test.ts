import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { buildSemanticIndex, encodeSemanticShards } from "@docs-sdk-dev/core"
import {
  createSemanticReader,
  openDocumentModule,
  openPinnedReader,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { assessFactCheck, createEvidenceReader } from "@docs-sdk-dev/reader/evidence"
import { sources } from "../examples/runtime/docs.config.ts"
import { sourceSession } from "../packages/node/src/source-session.ts"
import type { ReadSource } from "@docs-sdk-dev/core"
import type { SourceInstance } from "@docs-sdk-dev/core/sources"

const digest = (input: string | Uint8Array) => createHash("sha256").update(input).digest("hex")

test("pinned Example Runtime evidence binds every individual check to the provider inputs, exact fact and observed environment", async () => {
  const { facts: entities, receipts } = await publish(sources, async (path) => {
    const text = await readFile(join("examples/runtime", path), "utf8")
    return { text, revision: digest(text) }
  })
  const { index } = buildSemanticIndex([], { digest, entities })
  const shards = encodeSemanticShards(index, { digest })
  const manifest: Manifest = {
    schemaVersion: 1,
    buildRevision: "r",
    documents: [],
    semantic: shards.pointer,
    sources: receipts,
    contracts: { path: "contracts.json", status: "pass", warnings: 1, errors: 0, waived: 0 },
  }
  const id = "example:solid/counter"
  const finding = {
    entity: id,
    severity: "warning",
    contract: "needs-guide",
    message: "Link this example.",
    evidence: [],
  }
  const files = new Map(shards.files.map(({ path, text }) => [path, Buffer.from(text)]))
  const software = { name: "example-kit", version: "1.0.0" }
  files.set(
    "module.json",
    Buffer.from(
      JSON.stringify({ schemaVersion: 1, software, exports: { counter: { entity: id } } }),
    ),
  )
  files.set("manifest.json", Buffer.from(JSON.stringify(manifest)))
  files.set(
    "contracts.json",
    Buffer.from(JSON.stringify({ findings: [finding, { ...finding, entity: "example:other" }] })),
  )
  const inventory = Buffer.from(
    JSON.stringify({
      schemaVersion: 1,
      buildRevision: "r",
      files: Object.fromEntries(
        [...files].map(([path, bytes]) => [path, { sha256: digest(bytes), bytes: bytes.length }]),
      ),
    }),
  )
  files.set("artifacts.json", inventory)
  const host = { readBytes: async (path: string) => files.get(path)!, sha256: digest }
  const pinned = await openPinnedReader(digest(inventory), host)
  const module = await openDocumentModule(digest(inventory), software, host)
  assert.equal(module.status, "opened")
  assert.deepEqual(await module.evidenceFor("unpublished"), { status: "not-found" })
  const fromExport = await module.evidenceFor("counter")
  assert.equal(fromExport.status, "exact")
  const query = createEvidenceReader(pinned)
  const observed = await query(id, {}, { contracts: true })
  assert.equal(observed.status, "exact")
  assert.deepEqual(
    observed.checks.map((c) => [c.check, c.outcome]),
    ["build", "smoke", "accessibility", "screenshot"].map((check) => [check, "passed"]),
  )
  assert.deepEqual(fromExport.checks, observed.checks)
  assert.deepEqual(observed.findings, [finding])
  const check = observed.checks[1]!
  const variant = createSemanticReader(index).entity(id)!.variants[0]!
  const current = {
    entity: id,
    variant,
    validator: check.validator,
    software: check.software,
    environmentDigest: check.environmentDigest,
  }
  assert.deepEqual(assessFactCheck(check, current), { status: "passed" })
  assert.deepEqual(assessFactCheck(check, { ...current, entity: "section:installation#example" }), {
    status: "stale",
    reasons: ["subject"],
  })
  assert.deepEqual(
    assessFactCheck(check, {
      ...current,
      variant: { ...variant, revision: "changed" },
      software: {},
      validator: { ...check.validator, version: "changed" },
      environmentDigest: "changed",
    }),
    { status: "stale", reasons: ["revision", "software", "validator", "environment"] },
  )
  assert.deepEqual(assessFactCheck({ ...check, outcome: "skipped" }, current), {
    status: "unverified",
  })
  assert.deepEqual(assessFactCheck({ ...check, outcome: "failed" }, current), { status: "failed" })
  const unbound = createEvidenceReader({
    readText: pinned.readText,
    manifest: { ...manifest, sources: receipts.map((receipt) => ({ ...receipt, facts: [] })) },
  })
  const noEvidence = await unbound(id)
  assert.equal(noEvidence.status, "exact")
  assert.deepEqual(noEvidence.checks, [])
})

function publish(sources: readonly SourceInstance<never>[], read: ReadSource) {
  return sourceSession(read, [], undefined, [], true).publish(
    sources.map((from) => ({ id: from.sourceId!, from })),
  )
}
