import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { type TestContext } from "node:test"
import {
  createContextStore,
  createDimensionRuntime,
  createPersistenceRuntime,
  defineContextKey,
  definePersistenceAdapter,
  dimensionPersistenceBinding,
  validPersistenceId,
  type PersistenceDiagnostic,
} from "@docs-sdk-dev/reader"

function pending() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function files(test: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "docs-preferences-"))
  test.after(() => rmSync(directory, { recursive: true, force: true }))
  const address = (key: string) => join(directory, createHash("sha256").update(key).digest("hex"))
  return {
    read: (key: string) => {
      try {
        return readFileSync(address(key), "utf8")
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
      }
    },
    write: (key: string, record: string) => writeFileSync(address(key), record),
    remove: (key: string) => rmSync(address(key), { force: true }),
  }
}

test("stable semantic scope owners isolate persisted state across documents, editions, projects and accounts", (t) => {
  const disk = files(t)
  const scopes = ["project", "scope", "document", "section", "example"] as const
  const keys = scopes.map((scope) => ({
    id: scope,
    scope,
    default: "default",
    persistence: "disk",
  }))
  const document = { scope: "sdk", id: "install", dimensions: { locale: "en" } }
  const identity = { document, section: "commands", example: "typescript" }
  function open(projectId: string, account?: string, namespace?: string) {
    const persistence = createPersistenceRuntime({
      projectId,
      account,
      namespace,
      adapters: [{ id: "disk", ...disk }],
    })
    t.after(() => persistence.dispose())
    const root = createContextStore(keys, { persistence })
    t.after(() => root.dispose())
    return root
  }
  const root = open("orchard", "reader")
  root.set("project", "project")
  const scope = root.scope({ identity: { scope: "sdk" } })
  scope.set("scope", "scope")
  const page = scope.scope({ identity: { document } })
  page.set("document", "document")
  const section = page.scope({ identity: { section: "commands" } })
  section.set("section", "section")
  const example = section.scope({ identity: { example: "typescript" } })
  example.set("example", "example")
  for (const key of scopes) assert.equal(example.get(key), key)

  const override = example.scope({ values: { project: "preview" }, locked: ["project"] })
  assert.equal(override.get("project"), "preview")
  assert.throws(() => override.set("project", "hidden"), /read only/i)
  assert.throws(() => override.scope({ values: { project: "hidden" } }), /read only/i)
  const isolated = example.scope({ values: { scope: "preview-scope" } })
  isolated.set("scope", "only-preview")
  assert.equal(example.get("scope"), "scope")
  example.dispose()
  assert.throws(() => isolated.get("scope"), /disposed/i)

  const anotherSession = open("orchard", "reader")
  const translated = anotherSession.scope({
    identity: { ...identity, document: { ...document, dimensions: { locale: "zh" } } },
  })
  for (const key of scopes) assert.equal(translated.get(key), key)
  const otherExample = anotherSession.scope({ identity: { ...identity, example: "go" } })
  assert.equal(otherExample.get("example"), "default")
  const otherProduct = anotherSession.scope({
    identity: { ...identity, document: { ...document, scope: "framework" } },
  })
  assert.equal(otherProduct.get("project"), "project")
  for (const key of scopes.slice(1)) assert.equal(otherProduct.get(key), "default")
  for (const other of [
    open("another", "reader"),
    open("orchard", "other"),
    open("orchard", "reader", "preview"),
  ])
    for (const key of scopes) assert.equal(other.scope({ identity }).get(key), "default")

  const diagnostics: PersistenceDiagnostic[] = []
  const persistence = createPersistenceRuntime({
    projectId: "preview",
    adapters: [{ id: "disk", ...disk }],
    onError: (detail) => diagnostics.push(detail),
  })
  const preview = createContextStore([keys[4]!], { persistence })
  preview.set("example", "temporary")
  assert.equal(preview.get("example"), "temporary")
  assert.deepEqual(persistence.snapshot(), {})
  assert.equal(diagnostics[0]?.code, "missing-identity")
  preview.dispose()
  persistence.dispose()
})

test("bound Context and Dimension share one selection, URL intent and storage record", (t) => {
  const disk = files(t)
  let writes = 0
  const persistence = createPersistenceRuntime({
    projectId: "orchard",
    adapters: [
      {
        id: "disk",
        ...disk,
        write(key, record) {
          writes++
          disk.write(key, record)
        },
      },
    ],
  })
  t.after(() => persistence.dispose())
  const document = { scope: "sdk", id: "install", dimensions: {} }
  const runtime = createDimensionRuntime(
    {
      documents: [{ identity: document, route: "/install/" }],
      dimensionDeclarations: [
        {
          owner: { kind: "project" },
          source: "project",
          definitions: {
            framework: {
              kind: "preference",
              contextKey: "framework",
              values: ["solid", "react", "next"],
              default: "solid",
              persistence: "disk",
            },
          },
        },
      ],
    },
    { persistence },
  )
  const binding = dimensionPersistenceBinding(runtime.registry.all[0]!)
  const framework = defineContextKey({
    id: "framework",
    values: ["solid", "react", "next"],
    default: "solid",
  })
  const actions: string[] = []
  const context = createContextStore([framework], {
    persistence,
    bindings: { framework: binding },
    requested: { framework: "next" },
    onSelect: (_, value) => actions.push(String(value)),
  })
  const changes: string[] = []
  let revisions = 0
  context.subscribe(framework, (value) => changes.push(value))
  runtime.subscribe(() => revisions++)
  assert.equal(context.get(framework), "next")
  assert.equal(writes, 0)
  const placement = context.scope({
    identity: { document, section: "chooser" },
    inheritWrites: true,
  })
  placement.bridge({ read: ["framework"], write: ["framework"] }).set(framework, "solid")
  assert.equal(runtime.inspect(document).requested.framework, "solid")
  assert.equal(runtime.inspect(document).persisted?.framework, "solid")
  assert.equal(revisions, 1)
  assert.equal(writes, 1)
  assert.deepEqual(changes, ["solid"])
  assert.deepEqual(actions, ["solid"])
  context.setRequested({ framework: "next" })
  assert.equal(context.get(framework), "next")
  assert.equal(writes, 1)
  runtime.select(document, "framework", "react")
  assert.equal(context.resolution(framework).persisted, "react")
  assert.equal(context.get(framework), "next")
  assert.equal(writes, 2)
  context.setRequested({})
  assert.equal(context.get(framework), "react")
  const independent = createContextStore([{ ...framework, persistence: "disk" }], { persistence })
  assert.equal(independent.get(framework), "solid")
  independent.set(framework, "next")
  assert.equal(runtime.inspect(document).persisted?.framework, "react")
  assert.equal(Object.keys(persistence.snapshot()).length, 2)
  assert.equal(Object.keys(context.persistenceSnapshot()).length, 1)
  assert.notDeepEqual(context.persistenceSnapshot(), independent.persistenceSnapshot())
  assert.throws(
    () =>
      context.batch(() => {
        context.set(framework, "solid")
        throw new Error("rollback")
      }),
    /rollback/,
  )
  assert.equal(writes, 3)
  assert.equal(context.get(framework), "react")
  context.reset(framework)
  assert.deepEqual(runtime.inspect(document).persisted, {})
  assert.equal(context.get(framework), "solid")
  assert.deepEqual(actions, ["solid", "undefined"])
  context.dispose()
  independent.dispose()
  runtime.dispose()
})

test("legacy records migrate once; deferred request snapshots, validation and expiration fail safely", async (t) => {
  const disk = files(t)
  const legacy = ["context", "framework"].join(":")
  disk.write(legacy, JSON.stringify("solidjs"))
  const errors: PersistenceDiagnostic[] = []
  let time = 100
  let migrations = 0
  let reads = 0
  const adapter = definePersistenceAdapter({
    id: "disk",
    ...disk,
    read(key) {
      reads++
      return disk.read(key)
    },
    readLegacy: ({ kind, id }) => disk.read([kind, id].join(":")),
    removeLegacy: ({ kind, id }) => disk.remove([kind, id].join(":")),
  })
  const key = defineContextKey({
    id: "framework",
    default: "react",
    values: ["solid", "react"],
    persistence: { adapter: "disk", version: 2, expiration: 500, migrate: "framework-v2" },
  })
  function open(options: { defer?: boolean; initial?: Record<string, string> } = {}) {
    const runtime = createPersistenceRuntime({
      projectId: "docs",
      adapters: [adapter],
      now: () => time,
      migrations: {
        "framework-v2": (value, version) => {
          migrations++
          assert.equal(version, 1)
          return value === "solidjs" ? "solid" : undefined
        },
      },
      onError: (error) => errors.push(error),
      ...options,
    })
    const store = createContextStore([key], { persistence: runtime })
    t.after(() => {
      store.dispose()
      runtime.dispose()
    })
    return { runtime, store }
  }
  const server = open()
  assert.equal(server.store.get(key), "solid")
  assert.equal(migrations, 1)
  assert.equal(disk.read(legacy), undefined)
  const initial = server.runtime.snapshot()
  const [address] = Object.keys(initial)
  assert.ok(address)
  const previousReads = reads
  const client = open({ defer: true, initial })
  assert.equal(client.store.get(key), server.store.get(key))
  assert.equal(reads, previousReads)
  await client.runtime.restore()
  assert.equal(client.store.get(key), "solid")
  assert.equal(migrations, 1)
  time = 300
  client.store.set(key, "solid")
  time = 600
  assert.equal(open().store.get(key), "solid")
  time = 801
  assert.equal(open().store.get(key), "react")
  disk.write(address, JSON.stringify({ version: 2, value: "removed-framework" }))
  assert.equal(open().store.get(key), "react")
  assert.equal(errors.at(-1)?.code, "invalid-record")
  disk.write(address, "invalid JSON")
  assert.equal(open().store.get(key), "react")
  assert.equal(errors.at(-1)?.code, "invalid-record")

  const unavailable = createPersistenceRuntime({
    projectId: "docs",
    adapters: [
      {
        ...adapter,
        read: () => {
          throw new Error("storage blocked")
        },
      },
    ],
    onError: (error) => errors.push(error),
  })
  const fallback = createContextStore([key], { persistence: unavailable })
  assert.equal(fallback.get(key), "react")
  assert.equal(errors.at(-1)?.code, "adapter")
  fallback.set(key, "solid")
  assert.equal(fallback.get(key), "solid")
  fallback.dispose()
  unavailable.dispose()
})

test("async restoration cannot replace local intent, and writes and reset execute in order", async (t) => {
  const disk = files(t)
  const delayedRead = pending()
  const delayedWrite = pending()
  const finished = pending()
  const order: string[] = []
  let readSignal: AbortSignal | undefined
  const adapter = definePersistenceAdapter({
    id: "account-disk",
    async read(key, { signal }) {
      readSignal = signal
      await delayedRead.promise
      return disk.read(key) ?? JSON.stringify({ version: 1, value: "initial" })
    },
    async write(key, record) {
      order.push("write-start")
      await delayedWrite.promise
      disk.write(key, record)
      order.push("write-finish")
    },
    async remove(key) {
      disk.remove(key)
      order.push("reset")
      finished.resolve()
    },
  })
  const key = defineContextKey({
    id: "framework",
    default: "default",
    values: ["default", "initial", "chosen", "queued"],
    persistence: "account-disk",
  })
  const runtime = createPersistenceRuntime({
    projectId: "docs",
    account: "reader",
    adapters: [adapter],
  })
  const store = createContextStore([key], { persistence: runtime })
  const restored = runtime.restore()
  store.set(key, "chosen")
  delayedRead.resolve()
  await restored
  assert.equal(store.get(key), "chosen")
  store.set(key, "queued")
  store.reset(key)
  assert.equal(store.get(key), "default")
  assert.deepEqual(order, ["write-start"])
  delayedWrite.resolve()
  await finished.promise
  assert.deepEqual(order, ["write-start", "write-finish", "reset"])
  assert.equal(store.resolution(key).persisted, undefined)
  store.dispose()
  runtime.dispose()
  assert.equal(readSignal?.aborted, true)
})

test("scoped package names can identify publications and existing ContextStorage IDs stay unqualified", () => {
  assert.equal(validPersistenceId("@orchard/docs"), true)
  assert.equal(validPersistenceId("orchard/docs"), true)
  assert.equal(validPersistenceId("@orchard"), false)
  assert.equal(validPersistenceId("orchard docs"), false)
  const runtime = createPersistenceRuntime({ projectId: "@orchard/docs" })
  runtime.dispose()
  const values = new Map([["framework", "solid"]])
  const store = createContextStore(
    [{ id: "framework", default: "react", values: ["solid", "react"], persistence: "memory" }],
    {
      storage: {
        memory: {
          read: (id) => values.get(id),
          write(id, value) {
            if (typeof value === "string") values.set(id, value)
            else values.delete(id)
          },
        },
      },
    },
  )
  assert.equal(store.get("framework"), "solid")
  store.set("framework", "react")
  assert.deepEqual([...values], [["framework", "react"]])
  store.reset("framework")
  assert.equal(values.size, 0)
  store.dispose()
})
