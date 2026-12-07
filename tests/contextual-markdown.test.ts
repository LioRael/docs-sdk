import assert from "node:assert/strict"
import test from "node:test"
import { contextualMarkdown } from "@docs-sdk-dev/core"

const axes = [
  { name: "framework", values: ["solid", "react", "next"], default: "solid" },
  { name: "database", values: ["sqlite", "postgres"], default: "sqlite" },
]

test("conditional Markdown composes independent axes and resolves shared and specific branches", () => {
  const result = contextualMarkdown(
    [
      "# Guide",
      "",
      "<ContextContent>",
      '<When framework="react next" database="postgres">',
      "",
      "## Server storage",
      "",
      "</When>",
      '<When framework="react next">',
      "",
      "## Client storage",
      "",
      "</When>",
      "<When>",
      "",
      "## Shared storage",
      "",
      "</When>",
      "</ContextContent>",
      "",
      "Shared text",
    ].join("\n"),
    "test.mdx",
    axes,
  )
  assert.ok(result)
  assert.match(result.text, /Shared storage/)
  assert.doesNotMatch(result.text, /Client storage|Server storage|ContextContent/)
  assert.deepEqual(result.context, { database: "sqlite", framework: "solid" })
  const react = result.variants.find(
    ({ context }) => context.framework === "react" && context.database === "sqlite",
  )
  const next = result.variants.find(
    ({ context }) => context.framework === "next" && context.database === "postgres",
  )
  assert.match(react?.text ?? "", /Client storage[\s\S]*Shared text/)
  assert.match(next?.text ?? "", /Server storage[\s\S]*Shared text/)
  assert.doesNotMatch(next?.text ?? "", /Client storage|Shared storage/)
})

test("overlapping and undeclared selections fail at build time", () => {
  const source = `<ContextContent>
<When framework="react">

React

</When>
<When database="postgres">

Postgres

</When>
</ContextContent>`
  assert.throws(() => contextualMarkdown(source, "test.mdx", axes), /overlapping branches/)
  assert.throws(
    () => contextualMarkdown(source, "test.mdx", axes.slice(0, 1)),
    /declared Dimension values/,
  )
})

test("independent and nested conditions preserve surrounding text, branch specificity and line numbers", () => {
  const source = [
    "# Guide",
    "",
    '<When framework="react">',
    "",
    "React setup.",
    "",
    "<ContextContent>",
    '<When database="postgres">',
    "",
    "Postgres connection.",
    "",
    "</When>",
    "<When>",
    "",
    "Local connection.",
    "",
    "</When>",
    "</ContextContent>",
    "",
    "</When>",
    "",
    "Common notes.",
  ].join("\n")
  const result = contextualMarkdown(source, "guide.mdx", axes)
  assert.ok(result)
  assert.doesNotMatch(result.text, /React setup|Postgres connection|Local connection/)
  const react = result.variants.find(
    ({ context }) => context.framework === "react" && context.database === "postgres",
  )!.text
  assert.match(react, /React setup\.[\s\S]*Postgres connection\.[\s\S]*Common notes\./)
  assert.doesNotMatch(react, /Local connection|ContextContent|<When/)
  assert.equal(
    react.split("\n").indexOf("Postgres connection."),
    source.split("\n").indexOf("Postgres connection."),
  )
})
