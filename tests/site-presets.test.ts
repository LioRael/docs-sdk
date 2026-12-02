import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { execute } from "@docs-sdk-dev/cli"

test("six independently importable presets build through the Extension registry and allow explicit collection replacement", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/site-presets-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const file = async (name: string, contents: string) => {
    await mkdir(join(root, dirname(name)), { recursive: true })
    await writeFile(join(root, name), contents)
  }
  for (const dir of ["guide", "knowledge", "releases"]) await file("inputs/" + dir + "/intro.md", "# Welcome\n\nNotes for " + dir)
  await file("src/public.tsx", "export function Button(props: { label: string }) { return <button>{props.label}</button> }\nexport interface Options { label: string }")
  await file("api.json", JSON.stringify({ openapi: "3.0.0", info: { title: "Public API", version: "1" }, paths: {
    "/pets": { get: { operationId: "listPets", responses: { "200": { description: "Pet list" } } } },
  } }))
  const config = `import { documentation, knowledgeBase, changelog } from "@docs-sdk-dev/core/presets"
import { componentLibrary, sdkReference } from "@docs-sdk-dev/typescript"
import { apiReferencePreset } from "@docs-sdk-dev/openapi"
import { selectExtension } from "@docs-sdk-dev/core/extensions"
import { defineCollection, files, postTemplate } from "@docs-sdk-dev/core/authoring"
export default { presets: [
  documentation({pattern:"inputs/guide/*.md"}), knowledgeBase({pattern:"inputs/knowledge/*.md"}), changelog({pattern:"inputs/releases/*.md"}),
  selectExtension(componentLibrary({entry:"src/public.tsx", select:["Button"]}), ["collections"]),
  sdkReference({entry:"src/public.tsx", exports:["Options"]}), apiReferencePreset("api.json"),
] }`
  await file("docs.config.ts", config)
  async function build() {
    const result = await execute(root, { operation: "docs.build" })
    assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
    return JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")).documents as { route: string; identity: { scope: string } }[]
  }
  const pages = await build()
  assert.deepEqual(pages.map(page => page.identity.scope).sort(), ["api", "components", "guide", "knowledge", "releases", "sdk"])
  const sdk = pages.find(page => page.identity.scope === "sdk")!
  assert.match(await readFile(join(root, "dist/site", sdk.route, "index.html"), "utf8"), /Options/)
  await file("inputs/override.md", "# Replacement\n\nExplicit collection.")
  await file("docs.config.ts", config.replace("] }", '], collections: [defineCollection({id:"knowledge",from:files("inputs/override.md"),template:postTemplate()})] }'))
  const updated = await build()
  assert.equal(updated.filter(page => page.identity.scope === "knowledge").length, 1)
  assert.ok(updated.some(page => page.route.includes("override")))
})
