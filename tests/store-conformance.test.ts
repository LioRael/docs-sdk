import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import {
  createMemoryContentStore,
  supportsAtomicDrafts,
  supportsPublication,
} from "@docs-sdk-dev/core/edit"
import { verifyContentStore, verifyStoreCapabilities } from "@docs-sdk-dev/core/testing"
import { createFileContentStore } from "../packages/cli/src/content-store.ts"

const memory = () =>
  createMemoryContentStore((text) => createHash("sha256").update(text).digest("hex"))
test("both adapters satisfy the portable draft and publication contracts", async (t) => {
  const file = async () => {
    const dir = await mkdtemp(join(tmpdir(), "docs-contract-"))
    t.after(() => rm(dir, { recursive: true, force: true }))
    return createFileContentStore(dir)
  }
  assert.deepEqual(await verifyStoreCapabilities(file), {
    drafts: true,
    atomicDrafts: false,
    publication: true,
  })
  assert.deepEqual(await verifyStoreCapabilities(memory), {
    drafts: true,
    atomicDrafts: true,
    publication: true,
  })
})
test("a host that discards requested historical revisions fails with the specific requirement", async () => {
  const store = memory()
  await assert.rejects(
    verifyContentStore(() => ({ ...store, read: (id) => store.read(id) })),
    /historical reads/,
  )
})

test("a draft-only host previews and saves without running partial publication methods", async () => {
  const { editorialPreview } = await import("../examples/content/src/editorial-preview.ts")
  const create = () => {
    const { read, commit } = memory()
    return {
      read,
      commit,
      publish() {
        throw new Error("Unexpected publish")
      },
    }
  }
  const store = create()
  assert.equal(supportsAtomicDrafts(store), false)
  assert.equal(supportsPublication(store), false)
  assert.deepEqual(await verifyStoreCapabilities(create), {
    drafts: true,
    atomicDrafts: false,
    publication: false,
  })
  const source = "tests/fixtures/fumadocs/content/docs/faq.md"
  const result = await editorialPreview(source, "MIT", "reviewed MIT", store)
  assert.match(result.preview, /reviewed MIT/)
  assert.deepEqual(result.draft, await store.read(source))
  assert.equal(result.published, null)
  assert.equal(result.restored, null)
})
