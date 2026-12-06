import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { documentMarkdown } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "@docs-sdk-dev/node/internal/project"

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
