import assert from "node:assert/strict"
import test from "node:test"
import { defineExample } from "@docs-sdk-dev/core"
import { selectIslandPreloads, type IslandResourceFile } from "@docs-sdk-dev/web/islands"

test("head budget deduplicates ordered static files and skips candidates that exceed the remaining budget", () => {
  const file = (href: string, bytes?: number): IslandResourceFile => ({
    href,
    kind: "module",
    bytes,
  })
  const style: IslandResourceFile = { href: "/example.css", kind: "style", bytes: 10 }
  const runtime = file("/runtime.js", 30)
  const first = file("/first.js", 40)
  const skipped = file("/unknown-size.js")
  const last = file("/last.js", 15)
  const resource = (...files: IslandResourceFile[]) => ({ revision: "r1", files })
  assert.deepEqual(
    selectIslandPreloads(
      [resource(runtime, first, style), resource(skipped), resource(runtime, last, style)],
      { requests: 4, bytes: 100 },
    ),
    [runtime, first, style, last],
  )
})

test("example groups inherit preload and allow a specific context to override it", () => {
  const example = defineExample({
    id: "counter",
    markdown: "A counter",
    preload: "intent",
    variants: [
      { when: { framework: "solid" }, source: "counter.tsx" },
      { when: { framework: "react" }, source: "counter-react.tsx", preload: "none" },
    ],
  })
  assert.deepEqual(
    example.example.variants?.map((variant) => [variant.context.framework, variant.preload]),
    [
      ["react", "none"],
      ["solid", "intent"],
    ],
  )
})
