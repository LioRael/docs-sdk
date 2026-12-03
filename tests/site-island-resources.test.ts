import assert from "node:assert/strict"
import { test } from "node:test"
import { staticChunkClosure } from "../packages/site/src/chunk-closure.ts"

test("the Site chunk graph follows only static imports and keeps shared CSS order", () => {
  const result = staticChunkClosure(["example", "runtime"], {
    example: { file: "example.js", imports: ["left", "right"], css: ["example.css"] },
    left: { file: "left.js", imports: ["shared"], css: ["left.css"] },
    right: { file: "right.js", imports: ["shared", "runtime"], css: ["shared.css", "right.css"] },
    runtime: { file: "runtime.js", imports: ["right"], css: ["runtime.css"] },
    shared: {
      file: "shared.js",
      imports: ["bare-runtime-package"],
      css: ["shared.css"],
      assets: ["icon.svg"],
    },
    lazy: { file: "lazy.js", css: ["lazy.css"] },
  })
  assert.deepEqual(result, {
    modules: ["shared.js", "left.js", "runtime.js", "right.js", "example.js"],
    css: ["shared.css", "left.css", "runtime.css", "right.css", "example.css"],
    assets: ["icon.svg"],
  })
})
