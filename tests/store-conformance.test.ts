import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { verifyAtomicContentStore, verifyContentStore, verifyPublicationStore } from "@docs-sdk-dev/core/testing"
import { createFileContentStore } from "../packages/cli/src/content-store.ts"

const memory = () => createMemoryContentStore(text => createHash("sha256").update(text).digest("hex"))
test("both adapters satisfy the portable draft and publication contracts", async t => {
  const file = async () => {
    const dir = await mkdtemp(join(tmpdir(), "docs-contract-"))
    t.after(() => rm(dir, { recursive: true, force: true }))
    return createFileContentStore(dir)
  }
  for (const create of [file, memory]) {
    await verifyContentStore(create)
    await verifyPublicationStore(create)
  }
})
test("a host that discards requested historical revisions fails with the specific requirement", async () => {
  const store = memory()
  await assert.rejects(verifyContentStore(() => ({ ...store, read: id => store.read(id) })), /historical reads/)
})

test("the in-memory store supports all-or-none draft writes", () => verifyAtomicContentStore(memory))
