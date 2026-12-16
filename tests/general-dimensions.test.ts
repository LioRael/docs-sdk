import { projectReadingChoices } from "@docs-sdk-dev/reader"
import assert from "node:assert/strict"
import test from "node:test"
import { dirname, resolve } from "node:path"
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises"
import { defineDimensions, type Manifest } from "@docs-sdk-dev/reader"
import { createDimensionBehavior } from "@docs-sdk-dev/solid/context"
import { buildSite } from "../packages/cli/src/operations.ts"

test("the same declared dimension policy drives Site, host and validation, keeping other axes on fallback", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dimensions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function file(path: string, text: string) {
    await mkdir(dirname(resolve(root, path)), { recursive: true })
    await writeFile(resolve(root, path), text)
  }
  await file(
    "docs.config.ts",
    `import { defineDimensions } from "@docs-sdk-dev/core"
    export default { site: { theme: { navigationPreset: "sidebar" } }, dimensions: defineDimensions({
      packageManager: { kind:"preference", values:["npm","bun"], default:"bun" },
      platform: { kind:"edition", values:["web","mac","linux"], default:"web", fallback:"web", label:"Runtime platform" },
      audience: { values:["authors","readers","admins"], label:"Audience" }
    }) }`,
  )
  for (const [platform, audience] of [
    ["web", "authors"],
    ["mac", "authors"],
    ["web", "readers"],
  ])
    await file(
      "content/pages/help/@platform=" + platform + "/@audience=" + audience + "/start.md",
      "# Help\n\nWelcome.",
    )
  await file(
    "site/theme.tsx",
    `export default { slots: { "navigation.filters": ({ dimensionControls }) =>
      dimensionControls?.("navigation.filters")
    }}`,
  )
  await buildSite(root)
  const site = resolve(root, "dist/site")
  const manifest = JSON.parse(await readFile(resolve(site, "manifest.json"), "utf8")) as Manifest
  assert.equal(manifest.documents.length, 3)
  assert.deepEqual(projectReadingChoices(manifest.dimensionDeclarations)?.packageManager, {
    values: ["npm", "bun"],
    default: "bun",
  })
  assert.ok(
    manifest.documents.every((page) => !Object.hasOwn(page.identity.dimensions, "packageManager")),
  )
  const behavior = createDimensionBehavior(manifest)
  const mac = manifest.documents.find((page) => page.identity.dimensions.platform === "mac")!
  const web = manifest.documents.find(
    (page) =>
      page.identity.dimensions.platform === "web" &&
      page.identity.dimensions.audience === "authors",
  )!
  const states = behavior.state(mac).dimensions
  assert.deepEqual(
    states.map((state) => state.label),
    ["Runtime platform", "Audience"],
  )
  assert.deepEqual(
    states[0]!.choices.map((choice) => [choice.value, choice.route, choice.via]),
    [
      ["web", web.route, undefined],
      ["mac", mac.route, undefined],
      ["linux", web.route, "fallback"],
    ],
  )
  const routes: string[] = []
  behavior.select(mac, "unknown", "other", (route) => routes.push(route))
  behavior.select(mac, "audience", "readers", (route) => routes.push(route))
  behavior.select(mac, "platform", "linux", (route) => routes.push(route))
  assert.deepEqual(routes, [web.route])
  const html = await readFile(resolve(site, "." + mac.route, "index.html"), "utf8")
  assert.ok(
    html.includes('aria-label="Runtime platform"') &&
      html.includes('data-via="fallback"') &&
      html.includes("admins (unavailable)"),
  )
  assert.throws(() => defineDimensions({ platform: { values: ["os"], fallback: "other" } }), {
    code: "DOCS_PROJECT_INVALID",
  })
  assert.throws(
    () => defineDimensions({ packageManager: { kind: "preference", values: ["invalid"] } }),
    { code: "DOCS_CONTEXT_INVALID" },
  )
  await file("content/pages/help/@platform=other/start.md", "# Other")
  await assert.rejects(buildSite(root), { code: "DOCS_PROJECT_INVALID" })
})
