import { playground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { buildSemanticIndex, createManifest } from "@docs-sdk-dev/core"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"
import { renderPage } from "../examples/react/src/page.ts"

const snapshot = await capture(playground)
const documents = await project(snapshot, await loadProject(playground, snapshot)).compile()
const manifest = createManifest(documents, "react-example")
const { index } = buildSemanticIndex(documents, { digest })
const key = (scope: string, id: string, dimensions: Record<string, string> = {}) =>
  manifest.documents.find(
    (document) =>
      document.identity.scope === scope &&
      document.identity.id === id &&
      JSON.stringify(Object.entries(document.identity.dimensions).sort()) ===
        JSON.stringify(Object.entries(dimensions).sort()),
  )!.key

test("React renders a component page from the manifest and semantic facts alone", () => {
  const html = renderPage({
    manifest,
    semantic: index,
    documentKey: key("components", "disclosure", { locale: "fr", version: "v1" }),
  })
  assert.match(html, /<h1>Disclosure \(français\)<\/h1>/)
  assert.match(
    html,
    /<nav data-slot="edition-dimension" data-dimension="locale" aria-label="Language"><span>Language<\/span><ul><li><a data-slot="edition-choice" href="\/components\/version\/v1\/locale\/en\/disclosure\/" hrefLang="en">English<\/a>/i,
    "React renders Core's edition parts",
  )
  assert.match(
    html,
    /<td><code>title<\/code><\/td><td><code>string<\/code><\/td><td>Yes<\/td><td>Text of the disclosure summary\.<\/td>/,
  )
  assert.match(
    html,
    /<td><code>defaultOpen<\/code><\/td><td><code>boolean<\/code><\/td><td>No<\/td>/,
  )
  assert.match(
    html,
    /<a href="#props">Propriétés<\/a>/,
    "the French section title comes from the manifest",
  )
  assert.doesNotMatch(
    html,
    />Disclosure</,
    "navigation lists the French edition, not the English one",
  )
  assert.match(html, /aria-current="page">Disclosure \(français\)<\/a>/)
})

test("React renders a guide with its description and no facts table", () => {
  const html = renderPage({ manifest, semantic: index, documentKey: key("guide", "authoring") })
  assert.match(html, /<h1>Authoring<\/h1><p>Write guides in Markdown or MDX/)
  assert.doesNotMatch(html, /<table>/)
  assert.match(html, /<h2>Reference<\/h2>/)
  const outline = renderPage({
    manifest,
    semantic: index,
    documentKey: key("guide", "getting-started"),
  })
  assert.match(
    outline,
    /<li data-level="1"><a href="#start-locally">Start locally<\/a><\/li>/,
    "the outline comes from manifest headings",
  )
})

test("the React example uses the native React SDK without Solid or Site", async () => {
  const { dependencies } = JSON.parse(await readFile("examples/react/package.json", "utf8")) as {
    dependencies: Record<string, string>
  }
  assert.deepEqual(Object.keys(dependencies).sort(), [
    "@docs-sdk-dev/core",
    "@docs-sdk-dev/react",
    "@docs-sdk-dev/reader",
    "@docs-sdk-dev/web",
    "react",
    "react-dom",
  ])
})
