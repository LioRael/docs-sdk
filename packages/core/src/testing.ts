import { supportsAtomicDrafts, supportsPublication } from "./store-capabilities.js"
import type { AtomicContentStore, AuthoredContent, ContentStore, PublicationStore } from "./edit.js"

type Fixture<T> = () => T | Promise<T>
const id = "article:store-contract"
const markdown = (source: string): AuthoredContent => ({ format: "markdown", source })

function expect(condition: unknown, requirement: string): asserts condition {
  if (!condition) throw new Error("Content store contract: " + requirement)
}

async function rejects(action: () => unknown, requirement: string) {
  try {
    await action()
  } catch {
    return
  }
  throw new Error("Content store contract: " + requirement)
}

/** Exercise a fresh, disposable adapter. The fixture owner manages cleanup after the promise settles. */
export async function verifyContentStore(create: Fixture<ContentStore>) {
  const store = await create()
  expect((await store.read(id)) === null, "a missing draft reads as null")
  const original = await store.commit(id, null, markdown("original"))
  expect(
    original.id === id &&
      original.revision &&
      original.value.format === "markdown" &&
      original.value.source === "original",
    "commit returns its stored revision",
  )
  await rejects(
    () => store.commit(id, null, markdown("duplicate")),
    "create cannot replace an existing draft",
  )
  const candidates = ["left", "right"]
  const results = await Promise.allSettled(
    candidates.map((text) => store.commit(id, original.revision, markdown(text))),
  )
  const winners = results.flatMap((result, i) =>
    result.status === "fulfilled" ? [{ revision: result.value, text: candidates[i] }] : [],
  )
  expect(winners.length === 1, "exactly one concurrent replacement of the same revision succeeds")
  const winner = winners[0]!
  const current = await store.read(id)
  expect(
    current?.revision === winner.revision.revision &&
      current?.value.format === "markdown" &&
      current.value.source === winner.text,
    "the draft contains the successful replacement",
  )
  await rejects(
    () => store.commit(id, original.revision, markdown("stale")),
    "a stale revision cannot replace the draft",
  )
  expect(
    (await store.read(id))?.revision === current.revision,
    "a failed commit preserves the draft",
  )
  const pinned = await store.read(id, original.revision)
  expect(
    pinned?.value.format === "markdown" && pinned.value.source === "original",
    "historical reads preserve the original content",
  )
}

/** Run independently from verifyContentStore, using another empty fixture. */
export async function verifyPublicationStore(create: Fixture<PublicationStore>) {
  const store = await create()
  expect((await store.release()) === null, "an empty store has no live release")
  const first = await store.commit(id, null, markdown("first"))
  const hidden = await store.commit("article:private", null, markdown("private"))
  const initial = await store.publish(null, { [id]: first.revision })
  expect(
    (await store.readPublished(hidden.id)) === null,
    "publication exposes only selected documents",
  )
  const next = await store.commit(id, first.revision, markdown("next"))
  expect((await store.readPublished(id))?.revision === first.revision, "draft changes stay private")
  await rejects(
    () => store.publish(null, { [id]: next.revision }),
    "publication checks the expected live revision",
  )
  await rejects(
    () => store.publish(initial.revision, { [id]: first.revision }),
    "publication checks selected draft revisions",
  )
  expect(
    (await store.release())?.revision === initial.revision,
    "failed publication preserves the live release",
  )
  const latest = await store.publish(initial.revision, { [id]: next.revision })
  expect(
    (await store.readPublished(id))?.revision === next.revision,
    "publishing advances the live document",
  )
  expect(
    (await store.readPublished(id, initial.revision))?.revision === first.revision,
    "pinned publications remain readable",
  )
  if (store.readPublishedBatch) {
    const records = await store.readPublishedBatch([hidden.id, id, id], initial.revision)
    expect(
      records.length === 3 &&
        records[0] === null &&
        records[1]?.id === id &&
        records[1].revision === first.revision &&
        records[2]?.id === id &&
        records[2].revision === first.revision,
      "pinned batches preserve requested order, missing members and duplicates",
    )
  }
  await rejects(
    () => store.rollback(initial.revision, initial.revision),
    "rollback checks the expected live revision",
  )
  await store.rollback(latest.revision, initial.revision)
  expect(
    (await store.readPublished(id))?.revision === first.revision &&
      (await store.read(id))?.revision === next.revision,
    "rollback restores published content while retaining the draft",
  )
}

/** Verify all-or-none draft CAS on a fresh adapter that explicitly offers commitBatch. */
export async function verifyAtomicContentStore(create: Fixture<AtomicContentStore>) {
  const store = await create()
  const secondId = "fragment:store-contract"
  const [first, second] = await store.commitBatch(
    [id, secondId].map((id) => ({ id, expected: null, value: markdown("base") })),
  )
  expect(
    first?.id === id && second?.id === secondId,
    "a batch returns both revisions in input order",
  )
  const candidates = [id, secondId].map((id, index) => ({
    id,
    expected: index ? second.revision : first.revision,
    value: markdown("changed"),
  }))
  await rejects(
    () => store.commitBatch([candidates[0]!, { ...candidates[1]!, expected: null }]),
    "one stale draft rejects the entire batch",
  )
  expect(
    (await store.read(id))?.revision === first.revision,
    "a later conflict preserves the first draft",
  )
  await rejects(
    () => store.commitBatch([candidates[0]!, candidates[0]!]),
    "a repeated document rejects the batch",
  )
  expect(
    (await store.read(id))?.revision === first.revision,
    "duplicate IDs preserve existing drafts",
  )
  const attempts = await Promise.allSettled(
    ["left", "right"].map((text) =>
      store.commitBatch(candidates.map((item) => ({ ...item, value: markdown(text) }))),
    ),
  )
  expect(
    attempts.filter((attempt) => attempt.status === "fulfilled").length === 1,
    "exactly one overlapping batch commits",
  )
  const left = await store.read(id),
    right = await store.read(secondId)
  expect(
    left?.value.format === "markdown" &&
      right?.value.format === "markdown" &&
      left.value.source === right.value.source &&
      ["left", "right"].includes(left.value.source),
    "both drafts came from the same winning batch",
  )
}

/** Exercise each supported contract on a fresh disposable fixture. Return the contracts that passed. */
export async function verifyStoreCapabilities(create: Fixture<ContentStore>) {
  const drafts = await create()
  const atomicDrafts = supportsAtomicDrafts(drafts)
  const publication = supportsPublication(drafts)
  await verifyContentStore(() => drafts)
  if (atomicDrafts) {
    const store = await create()
    expect(supportsAtomicDrafts(store), "each fixture must offer the same atomic draft capability")
    await verifyAtomicContentStore(() => store)
  }
  if (publication) {
    const store = await create()
    expect(supportsPublication(store), "each fixture must offer the same publication capability")
    await verifyPublicationStore(() => store)
  }
  return { drafts: true, atomicDrafts, publication }
}
