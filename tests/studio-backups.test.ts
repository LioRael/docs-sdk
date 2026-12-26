import test from "node:test"
import assert from "node:assert/strict"
import { draftStore, type DraftCopy } from "../packages/site/assets/studio-backups.ts"

const page: DraftCopy = {
  file: "content/pages/guide/start.md",
  route: "/guide/start/",
  original: "# Start",
  candidate: "# Start here",
  mode: "inline",
}

function browser() {
  const items = new Map<string, string>()
  const storage: Storage = {
    key: (index) => Array.from(items.keys())[index] ?? null,
    get length() {
      return items.size
    },
    removeItem(key) {
      items.delete(key)
    },
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      items.set(key, value)
    },
    clear() {
      items.clear()
    },
  }
  return { items, storage, store: draftStore("one", () => storage) }
}

test("the same local origin only restores valid drafts belonging to this project", () => {
  const { items, storage, store } = browser()
  const other = draftStore("two", () => storage)
  const draft = store.write(page)
  const another = other.write(page)
  items.set(store.prefix + crypto.randomUUID(), "{")
  items.set(store.prefix + crypto.randomUUID(), JSON.stringify(draft))
  items.set("docs-sdk:dev-toolbar", "dock")
  for (const invalid of [
    { mode: "review" },
    { time: 1e22 },
    { file: 1 },
    { candidate: page.original },
  ]) {
    const id = crypto.randomUUID()
    items.set(store.prefix + id, JSON.stringify({ ...draft, id, ...invalid }))
  }
  assert.deepEqual(store.list(), [draft])
  assert.deepEqual(other.list(), [another])
  assert.equal(store.forget(draft), true)
  assert.deepEqual(store.list(), [])
  assert.deepEqual(other.list(), [another])
  assert.equal(items.get("docs-sdk:dev-toolbar"), "dock")
})

test("another tab can fork a draft without deleting a newer update or another edition", () => {
  const { store } = browser()
  const edited = store.write(page)
  const edition = store.write({ ...page, route: "/en/guide/start/" })
  const current = store.write({ ...page, candidate: "# Newest" }, edited)
  const forked = store.write(edited)
  assert.notEqual(forked.id, edited.id)
  assert.equal(store.forget(edited), false)
  assert.equal(store.forget(forked), true)
  assert.equal(store.list().length, 2)
  assert.deepEqual(
    store.list().find((draft) => draft.id === edited.id),
    current,
  )
  assert.deepEqual(
    store.list().find((draft) => draft.id === edition.id),
    edition,
  )
})

test("draft recovery keeps usable edits when merge state is invalid and distinguishes same-time updates", () => {
  const { items, store } = browser()
  const saved = store.write({
    ...page,
    progress: { revision: "disk-a", index: 0, choices: [null, "mine", { lines: ["also mine"] }] },
  })
  assert.equal(store.present(saved), true)
  assert.deepEqual(store.list(), [saved])
  for (const progress of [
    { ...saved.progress, choices: [{ lines: [null] }] },
    { ...saved.progress, choices: ["unchecked"] },
    { ...saved.progress, index: -1 },
    { ...saved.progress, revision: 3 },
  ]) {
    items.set(store.prefix + saved.id, JSON.stringify({ ...saved, progress }))
    const [copy] = store.list()
    assert.equal(copy?.progress, undefined)
    assert.equal(copy?.candidate, page.candidate)
    assert.equal(store.present(saved), false)
    assert.equal(store.forget(saved), false)
  }
  const settings = store.write({ ...page, mode: "settings", values: { title: "New " } })
  items.set(store.prefix + settings.id, JSON.stringify({ ...settings, values: { title: "New" } }))
  assert.equal(store.forget(settings), false)
})
