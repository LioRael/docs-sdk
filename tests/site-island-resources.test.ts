import assert from "node:assert/strict"
import { test } from "node:test"
import type { Document } from "@docs-sdk-dev/core"
import { planPageResources } from "../packages/site/assets/page-resources.ts"
import { rendererStylePlan } from "../packages/site/src/style-graph.ts"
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

test("native stylesheet closures stay route-local while unknown SSR branches retain their CSS", () => {
  const result = rendererStylePlan(
    {
      renderer: {
        file: "renderer.js",
        isEntry: true,
        imports: ["shared"],
        dynamicImports: ["one", "two", "theme"],
      },
      shared: { file: "shared.js", css: ["shared.css"] },
      theme: { file: "theme.js", css: ["theme.css"] },
      one: { file: "one.js", imports: ["shared"], css: ["one.css"], dynamicImports: ["child"] },
      two: { file: "two.js", css: ["two.css"] },
      child: { file: "child.js", css: ["child.css"] },
    },
    ["one", "two"],
  )
  assert.deepEqual(result, {
    shell: ["shared.css", "theme.css"],
    native: { one: ["one.css", "child.css"], two: ["two.css"] },
  })
})

test("the page plan selects styles and optional runtime from compiled content", () => {
  const assets = {
    script: "/assets/bootstrap.js",
    styles: ["/assets/shell.css", "/assets/twoslash.css", "/assets/overrides.css"],
    featureStyles: { "/assets/twoslash.css": "twoslash" as const },
    diagramScript: "/assets/diagram.js",
  }
  const options = { customRenderers: false, restricted: false, inlineExamples: false }
  const plan = (artifacts: { html: string }[], customRenderers = false) =>
    planPageResources(
      { identity: { dimensions: {} }, sections: [{ artifacts }] } as Document,
      assets,
      { ...options, customRenderers },
    )
  assert.deepEqual(
    plan([]).styles.map(({ href }) => href),
    ["/assets/shell.css", "/assets/overrides.css"],
  )
  assert.equal(plan([]).diagramScript, undefined)
  assert.deepEqual(
    plan([{ html: '<pre data-docs-twoslash=""><code>type</code></pre>' }]).styles.map(
      ({ href }) => href,
    ),
    assets.styles,
  )
  assert.equal(
    plan([{ html: '<pre><code class="language-mermaid">graph</code></pre>' }]).diagramScript,
    assets.diagramScript,
  )
  assert.deepEqual(
    plan([], true).styles.map(({ href }) => href),
    assets.styles,
  )
})
