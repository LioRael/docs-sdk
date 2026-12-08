import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { documentMarkdown } from "@docs-sdk-dev/core"
import {
  capture,
  projectDeclarations,
  loadProject,
  project,
} from "@docs-sdk-dev/node/internal/project"

test("dynamic directories publish only valid parent bindings and retain identity when a slug changes", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-parameters-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const products = "content/products/[product]"
  const versions = products + "/[version]"
  const symbols = versions + "/api/[symbol]"
  async function put(file: string, content: string | object) {
    const full = join(root, file)
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, typeof content === "string" ? content : JSON.stringify(content))
  }
  async function productMetadata(alias: string) {
    return put(products + "/_meta.json", {
      params: { product: [{ key: "kit", slug: alias }, "cli"] },
    })
  }
  await productMetadata("ui")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await put("package.json", { type: "module" })
  await put(versions + "/_meta.json", { params: { version: { source: "./source.ts" } } })
  await put(
    versions + "/source.ts",
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource(({ routeParameters }) => {
      if (!Object.isFrozen(routeParameters)) throw new Error("Route parameters must be immutable.")
      if (routeParameters.product === "kit") return [{ id: "v1", title: "Version one", data: {} }]
      if (routeParameters.product === "cli") return [{ id: "v2", slug: "v3", title: "Version three", data: {} }]
      throw new Error("Unexpected product")
    })
  `,
  )
  await put(symbols + "/_meta.json", { params: { symbol: { source: "./source.ts" } } })
  await put(
    symbols + "/source.ts",
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource(({ routeParameters }) => {
      if (routeParameters.product === "kit" && routeParameters.version === "v1")
        return [{ id: "button", title: "Button", data: {} }]
      if (routeParameters.product === "cli" && routeParameters.version === "v2")
        return [{ id: "init", title: "Init", data: {} }]
      throw new Error("Unexpected route binding")
    })
  `,
  )
  await put(versions + "/value.json", { projectName: "Toolkit" })
  await put(versions + "/index.md", "# Overview\n\n[Install](./installation.md)")
  await put(
    versions + "/installation.md",
    "# Install\n\n{{projectName}} {{resource.route#params.product}}",
  )
  await put(symbols + "/index.md", "# API\n\nSelected {{resource.route#params.symbol}}")
  async function compile() {
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot)).compile()
  }
  const docs = await compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/products/cli/v3/",
    "/products/cli/v3/api/init/",
    "/products/cli/v3/installation/",
    "/products/ui/v1/",
    "/products/ui/v1/api/button/",
    "/products/ui/v1/installation/",
  ])
  const ui = docs.find(({ route }) => route === "/products/ui/v1/")!
  assert.equal(ui.navigationDirectory ?? ui.identity.scope, "products/kit/v1")
  const cli = docs.find(({ route }) => route === "/products/cli/v3/")!
  assert.equal(cli.navigationDirectory ?? cli.identity.scope, "products/cli/v2")
  assert.match(documentMarkdown(ui), /\[Install\]\(\/products\/ui\/v1\/installation\/\)/)
  assert.match(
    documentMarkdown(docs.find(({ route }) => route === "/products/ui/v1/installation/")!),
    /Toolkit kit/,
  )
  await productMetadata("web-ui")
  const renamed = (await compile()).find(({ route }) => route === "/products/web-ui/v1/")
  assert.deepEqual(renamed?.identity, ui.identity)
  assert.equal(renamed?.key, ui.key)
})

test("a leaf Source enumerates complete tuples and publishes sibling pages from the same records", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-tuples-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const leaf = "content/catalog/[product]/[release]"
  await mkdir(join(root, leaf), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(root, leaf, "_meta.json"), '{"routeTuples":{"source":"./source.ts"}}')
  await writeFile(
    join(root, leaf, "source.ts"),
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    let calls = 0
    export default inlineSource(({ routeParameters }) => {
      if (Object.keys(routeParameters).length || ++calls > 1) throw new Error("Expected one unrestricted tuple enumeration.")
      return [
        { id: "ui-one", title: "UI one", data: { params: { product: { key: "kit", slug: "ui" }, release: "v1" } } },
        { id: "cli-two", title: "CLI two", data: { params: { product: "cli", release: "v2" } } },
      ]
    })
  `,
  )
  await writeFile(
    join(root, leaf, "index.md"),
    "# Release\n\nRead the [install guide](./install.md).",
  )
  await writeFile(
    join(root, leaf, "install.md"),
    "# Install\n\nEdition {{resource.route#params.release}}.",
  )
  const snapshot = await capture(root)
  const docs = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/catalog/cli/v2/",
    "/catalog/cli/v2/install/",
    "/catalog/ui/v1/",
    "/catalog/ui/v1/install/",
  ])
  assert.match(
    documentMarkdown(docs.find(({ route }) => route === "/catalog/ui/v1/")!),
    /\/catalog\/ui\/v1\/install\//,
  )
})

test("an explicit route edition controls URL placement while preserving one document identity", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-editions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const versions = join(root, "content/reference/[release]")
  await mkdir(versions, { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `
    export default { dimensions: { version: { kind: "edition", values: ["v1", "v2"], default: "v1" } } }
  `,
  )
  await writeFile(
    join(versions, "_meta.json"),
    JSON.stringify({
      params: {
        release: { dimension: "version", values: ["v1", { key: "v2", slug: "current" }] },
      },
    }),
  )
  await writeFile(join(versions, "index.md"), "# Reference\n\nRead the [setup guide](./setup.md).")
  await writeFile(
    join(versions, "setup.md"),
    "# Setup\n\nEdition {{resource.route#params.release}}.",
  )
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const docs = await project(snapshot, definition).compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/reference/current/",
    "/reference/current/setup/",
    "/reference/v1/",
    "/reference/v1/setup/",
  ])
  const v1 = docs.find(({ route }) => route === "/reference/v1/setup/")!
  const v2 = docs.find(({ route }) => route === "/reference/current/setup/")!
  assert.deepEqual(v1.identity, { scope: "reference", id: "setup", dimensions: { version: "v1" } })
  assert.deepEqual(v2.identity, { scope: "reference", id: "setup", dimensions: { version: "v2" } })
  assert.match(
    documentMarkdown(docs.find(({ route }) => route === "/reference/current/")!),
    /\/reference\/current\/setup\//,
  )
  await writeFile(
    join(root, "project.d.ts"),
    projectDeclarations({ snapshot, definition, documents: docs }),
  )
  await writeFile(
    join(root, "check.ts"),
    `
    import type { DocumentRouteParams, RouteParameters } from "./project"
    const exact: RouteParameters<"/reference/current/setup/"> = { release: "v2" }
    const old: RouteParameters<"/reference/v1/setup/"> = { release: "v1" }
    const generic: DocumentRouteParams<"reference/setup"> = old
    // @ts-expect-error The path uses an alias, the stable parameter is v2.
    const wrongAlias: RouteParameters<"/reference/current/setup/"> = { release: "current" }
    // @ts-expect-error The current route cannot take the old edition.
    const wrongEdition: RouteParameters<"/reference/current/setup/"> = old
    // @ts-expect-error The previous path is represented by its own published route.
    type InvalidRoute = RouteParameters<"/reference/v2/setup/">
  `,
  )
  const result = spawnSync(
    process.execPath,
    [
      resolve("node_modules/typescript-native/bin/tsc"),
      "--ignoreConfig",
      "--strict",
      "--noEmit",
      join(root, "check.ts"),
    ],
    { cwd: root, encoding: "utf8" },
  )
  assert.equal(result.status, 0, result.stdout + result.stderr)
})
