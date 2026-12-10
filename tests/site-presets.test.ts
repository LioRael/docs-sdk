import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { execute } from "@docs-sdk-dev/cli"

test("six independently importable presets build through the Extension registry and allow explicit collection replacement", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/site-presets-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const file = async (name: string, contents: string) => {
    await mkdir(join(root, dirname(name)), { recursive: true })
    await writeFile(join(root, name), contents)
  }
  for (const dir of ["guide", "knowledge", "releases"])
    await file("inputs/" + dir + "/intro.md", "# Welcome\n\nNotes for " + dir)
  await file(
    "src/public.tsx",
    "export function Button(props: { label: string }) { return <button>{props.label}</button> }\nexport interface Options { label: string }",
  )
  await file(
    "api.json",
    JSON.stringify({
      openapi: "3.0.0",
      info: { title: "Public API", version: "1" },
      paths: {
        "/pets": {
          get: { operationId: "listPets", responses: { "200": { description: "Pet list" } } },
        },
      },
    }),
  )
  const config = `import { documentation, knowledgeBase, changelog } from "@docs-sdk-dev/core/presets"
import { componentLibrary, sdkReference } from "@docs-sdk-dev/typescript"
import { apiReferencePreset } from "@docs-sdk-dev/openapi"
import { selectExtension } from "@docs-sdk-dev/core/extensions"
import { defineCollection, files, postTemplate } from "@docs-sdk-dev/core/authoring"
export default { extensions: [
  documentation({pattern:"inputs/guide/*.md"}), knowledgeBase({pattern:"inputs/knowledge/*.md"}), changelog({pattern:"inputs/releases/*.md"}),
  selectExtension(componentLibrary({entry:"src/public.tsx", select:["Button"]}), ["collections"]),
  sdkReference({entry:"src/public.tsx", exports:["Options"]}), apiReferencePreset("api.json"),
].map(extension => ({ extension, mode: "defaults" })) }`
  await file("docs.config.ts", config)
  async function build() {
    const result = await execute(root, { operation: "docs.build" })
    assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
    return JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")).documents as {
      route: string
      identity: { scope: string }
    }[]
  }
  const pages = await build()
  assert.deepEqual(pages.map((page) => page.identity.scope).sort(), [
    "api",
    "components",
    "guide",
    "knowledge",
    "releases",
    "sdk",
  ])
  const sdk = pages.find((page) => page.identity.scope === "sdk")!
  assert.match(await readFile(join(root, "dist/site", sdk.route, "index.html"), "utf8"), /Options/)
  await file("inputs/override.md", "# Replacement\n\nExplicit collection.")
  await file(
    "docs.config.ts",
    config.replace(
      'mode: "defaults" })) }',
      'mode: "defaults" })), collections: [defineCollection({id:"knowledge",from:files("inputs/override.md"),template:postTemplate()})] }',
    ),
  )
  const updated = await build()
  assert.equal(updated.filter((page) => page.identity.scope === "knowledge").length, 1)
  assert.ok(updated.some((page) => page.route.includes("override")))
})

test("the SDK reference resolves installed package exports and publishes complete overloads with their declaration evidence", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/sdk-module-reference-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pkg = join(root, "node_modules", "sdk-reference-fixture")
  await mkdir(pkg, { recursive: true })
  await writeFile(
    join(pkg, "package.json"),
    JSON.stringify({
      name: "sdk-reference-fixture",
      version: "1.2.0",
      type: "module",
      exports: {
        ".": { types: "./preferred.d.ts", default: "./index.js" },
        "./extras": { types: "./extras.d.ts" },
      },
    }),
  )
  await writeFile(
    join(pkg, "index.d.ts"),
    `export { lookup } from "./overloads.js"\nexport interface Options { label: string }`,
  )
  await writeFile(
    join(pkg, "overloads.d.ts"),
    `/** Look up an item by numeric ID or label. */\nexport declare function lookup(id: number): number;\nexport declare function lookup(label: string): string;`,
  )
  await writeFile(join(pkg, "extras.d.ts"), `export declare const extra: number;`)
  const config = `import { sdkReference } from "@docs-sdk-dev/typescript"
export default { extensions: [sdkReference({ scope: "reference", modules: {
  "sdk-reference-fixture": { id: "sdk", title: "Client API", exports: ["lookup"] },
  "sdk-reference-fixture/extras": {},
} })] }`
  await writeFile(join(root, "docs.config.ts"), config)
  const built = await execute(root, { operation: "docs.build" })
  assert.equal(built.status, "ok", JSON.stringify(built.diagnostics))
  const api = await readFile(join(root, "dist/site/content/reference/sdk/index.md"), "utf8")
  assert.match(
    api,
    /# Client API[\s\S]+lookup\(id: number\): number;[\s\S]+lookup\(label: string\): string;/,
  )
  assert.doesNotMatch(api, /Options/)
  assert.match(
    await readFile(
      join(root, "dist/site/content/reference/sdk-reference-fixture-extras/index.md"),
      "utf8",
    ),
    /extra: number/,
  )
  const result = await execute(root, {
    operation: "semantic.entity",
    input: { id: "symbol:reference/sdk/lookup" },
  })
  assert.equal(result.status, "ok")
  assert.match(JSON.stringify(result.result), /sdk-reference-fixture\/overloads\.d\.ts/)

  await writeFile(
    join(pkg, "overloads.d.ts"),
    "export declare function lookup(id: number): boolean;",
  )
  const updated = await execute(root, { operation: "docs.build" })
  assert.equal(updated.status, "ok", JSON.stringify(updated.diagnostics))
  assert.match(
    await readFile(join(root, "dist/site/content/reference/sdk/index.md"), "utf8"),
    /lookup\(id: number\): boolean/,
  )

  // This file did not exist when TypeScript probed the re-export earlier.
  await writeFile(
    join(pkg, "preferred.d.ts"),
    "export declare function lookup(id: number): bigint;",
  )
  const newDeclaration = await execute(root, { operation: "docs.build" })
  assert.equal(newDeclaration.status, "ok", JSON.stringify(newDeclaration.diagnostics))
  assert.match(
    await readFile(join(root, "dist/site/content/reference/sdk/index.md"), "utf8"),
    /lookup\(id: number\): bigint/,
  )

  await writeFile(join(root, "docs.config.ts"), config.replace('["lookup"]', '["missing"]'))
  const missing = await execute(root, { operation: "docs.build" })
  assert.notEqual(missing.status, "ok")
  assert.match(
    JSON.stringify(missing.diagnostics),
    /DOCS_TYPESCRIPT_REFERENCE.*Missing public export/,
  )
})

test("the package reference discovers typed exports and tracks changes to the installed manifest", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/sdk-package-reference-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pkg = join(root, "node_modules", "@fixture", "client")
  await mkdir(pkg, { recursive: true })
  const declaration = (name: string) =>
    writeFile(join(pkg, name + ".d.ts"), `export declare const ${name}: number`)
  await Promise.all(["client", "retry", "hidden", "later", "manual"].map(declaration))
  await writeFile(join(pkg, "styles.d.ts"), "export {}")
  const manifest = (later = false) =>
    writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name: "@fixture/client",
        type: "module",
        exports: {
          ".": { types: "./client.d.ts" },
          "./retry": { import: { types: "./retry.d.ts", default: "./retry.js" } },
          "./internal/hidden": { types: "./hidden.d.ts" },
          "./manual": { types: "./manual.d.ts" },
          "./styles.css": { types: "./styles.d.ts", default: "./styles.css" },
          "./logo.svg": "./logo.svg",
          ...(later && { "./later": { types: "./later.d.ts" } }),
        },
      }),
    )
  await manifest()
  await writeFile(
    join(root, "docs.config.ts"),
    `import { sdkReference } from "@docs-sdk-dev/typescript"
export default { extensions: [sdkReference({
  packages: ["@fixture/client"],
  modules: { "@fixture/client": { id: "public-client", title: "Public API" }, "@fixture/client/manual": false },
})] }`,
  )
  const page = (id: string) => readFile(join(root, "dist/site/content/sdk", id, "index.md"), "utf8")
  const build = async () => {
    const built = await execute(root, { operation: "docs.build" })
    assert.equal(built.status, "ok", JSON.stringify(built.diagnostics))
  }
  await build()
  assert.match(await page("public-client"), /# Public API[\s\S]+client: number/)
  assert.match(await page("client-retry"), /retry: number/)
  for (const id of [
    "client-internal-hidden",
    "client-manual",
    "client-styles-css",
    "client-logo-svg",
    "client-later",
  ])
    await assert.rejects(page(id), { code: "ENOENT" })
  await manifest(true)
  await build()
  assert.match(await page("client-later"), /later: number/)
})
