import assert from "node:assert/strict"
import test from "node:test"
import {
  createContextStore,
  defineContext,
  defineContextKey,
  defineDerivedContext,
} from "@docs-sdk-dev/core/context"

test("isolated previews derive live values from their effective context and transact authorized updates", () => {
  const framework = defineContextKey({
    id: "framework",
    default: "react",
    values: ["solid", "react", "vue", "svelte"],
  })
  const radius = defineContextKey({ id: "playground.radius", default: 8 })
  const label = defineDerivedContext({
    id: "label",
    dependencies: [framework.id, radius.id],
    compute: (c) => c.get(framework) + ":" + c.get(radius),
  })
  const root = createContextStore([framework, radius, label])
  const preview = root.scope({ values: { framework: "vue" }, locked: ["framework"] })
  const bridge = preview.bridge({ read: ["label", radius.id], write: [radius.id] })
  const seen: string[] = []
  bridge.subscribe(label, (v) => seen.push(v))
  root.set(framework, "svelte")
  assert.deepEqual(seen, [])
  bridge.batch(() => {
    bridge.set(radius, 12)
    bridge.update(radius, (current) => current + 2)
  })
  assert.deepEqual(seen, ["vue:14"])
  assert.equal(root.get(radius), 8)
  assert.throws(
    () =>
      bridge.batch(() => {
        bridge.set(radius, 1)
        bridge.set("framework", "solid")
      }),
    /unauthorized/i,
  )
  assert.equal(bridge.get(radius), 14)
  assert.throws(() => preview.scope({ values: { framework: "solid" } }), /read only/i)
  assert.throws(() => preview.bridge({ read: [radius.id] }).set(radius, 2), /unauthorized/i)
  bridge.reset(radius)
  root.set(radius, 3)
  assert.deepEqual(seen, ["vue:14", "vue:8", "vue:3"])
  preview.dispose()
  root.set(radius, 10)
  assert.throws(() => bridge.get(radius), /disposed/i)
  assert.equal(seen.at(-1), "vue:3")
})
test("cycles, undeclared reads, unsupported enum values and invalid writes are diagnosed", () => {
  assert.throws(
    () => createContextStore([{ id: "x", dependencies: ["x"], compute: () => "x" }]),
    /cycle/i,
  )
  const store = createContextStore([
    { id: "x", default: 1, writable: false },
    { id: "y", dependencies: [], compute: (c) => c.get("x") },
  ])
  assert.throws(() => store.get("y"), /undeclared dependency/i)
  assert.throws(() => store.set("x", 2), /read only/i)
  assert.throws(() => store.get("z"), /unknown key/i)
})
test("conditional content recomputes once per effective transaction and cannot implicitly write", async () => {
  const { content } = await import("@docs-sdk-dev/core/content")
  const root = createContextStore([
    { id: "framework", default: "react" },
    { id: "manager", default: "npm" },
    { id: "unrelated", default: 0 },
  ])
  let builds = 0
  const projection = content.dynamic((c) => {
    builds++
    const framework = c.get("framework")
    return content.group([
      content.paragraph(
        framework === "raw" ? "Download" : c.get("manager") + " install @acme/" + framework,
      ),
    ])
  })
  const results: unknown[] = []
  const stop = projection.subscribe(root.bridge({ read: ["framework", "manager"] }), (tree) =>
    results.push(tree.blocks),
  )
  root.set("unrelated", 1)
  root.batch(() => {
    root.set("framework", "vue")
    root.set("manager", "bun")
  })
  root.set("framework", "raw")
  root.set("manager", "pnpm")
  stop()
  root.set("framework", "react")
  assert.deepEqual(
    results,
    ["npm install @acme/react", "bun install @acme/vue", "Download"].map((text) => [
      content.paragraph(text),
    ]),
  )
  assert.equal(builds, 3)
  assert.throws(
    () =>
      root.observe(
        () => root.set("unrelated", 3),
        () => {},
      ),
    /write during read/i,
  )
})

test("one context declaration publishes only selected resource dimensions and reading preferences", () => {
  const framework = defineContextKey({
    id: "framework",
    default: "react",
    values: ["react", "solid", "other"],
    validate: (value) => value !== "other",
  })
  const radius = defineContextKey({ id: "radius", default: 8 })
  const policy = defineContext({
    keys: [framework, radius],
    dimensions: [framework],
    preferences: ["framework"],
    grants: { dial: { read: ["radius"] } },
  })
  assert.deepEqual(Object.keys(policy.dimensions), ["framework"])
  assert.deepEqual(policy.preferences.framework?.values, ["react", "solid"])
  assert.deepEqual(policy.keys[0]?.values, ["react", "solid"])
  assert.throws(() => defineContext({ keys: [radius], dimensions: ["radius"] }), /string choices/)
  assert.throws(
    () => defineContext({ keys: [], grants: { dial: { read: ["radius"] } } }),
    /Unknown granted/,
  )
})
