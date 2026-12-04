import assert from "node:assert/strict"
import test from "node:test"
import { examples, discover, type ExampleDiscovery } from "@docs-sdk-dev/core/sources"
import type { SourceContext } from "@docs-sdk-dev/core/sources"

const paths = ["demo/react/widget.tsx", "demo/meta/example.meta.json", "demo/meta/example.meta.ts"]
const host: SourceContext = {
  scope: "demo",
  files: paths,
  glob: () => paths,
  stat: async () => undefined,
  read: async (path) => ({
    text: path.endsWith(".json") ? '{"id":"escape","module":"../secret.ts"}' : "body",
    revision: path,
  }),
}
test("relative discovery diagnoses both conflicting modules regardless of traversal order and deduplicates identical input", async () => {
  const one: ExampleDiscovery = () => [
    { id: "widget", module: "react/widget.tsx", when: { framework: "react" } },
  ]
  const two: ExampleDiscovery = () => [
    { id: "widget", module: "other.tsx", when: { framework: "react" } },
  ]
  for (const list of [
    [one, two],
    [two, one],
  ])
    await assert.rejects(
      async () => examples({ root: "demo", discover: list }).load(host),
      /other\.tsx, react\/widget\.tsx/,
    )
  assert.equal(
    (await examples({ root: "demo", discover: [one, one] }).load(host)).records?.length,
    1,
  )
})
test("metadata modules require a trusted host and nested file paths stay within their example directory", async () => {
  await assert.rejects(
    async () =>
      examples({ root: "demo", discover: [discover.modules({ pattern: "**/*.json" })] }).load(host),
    /inside the example directory/,
  )
  await assert.rejects(
    async () =>
      examples({ root: "demo", discover: [discover.modules({ pattern: "**/*.ts" })] }).load(host),
    /cannot load trusted metadata modules/,
  )
})
