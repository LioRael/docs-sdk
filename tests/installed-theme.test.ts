import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, unlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { captureThemePackage } from "../packages/node/src/theme-packages.ts"
import { impact } from "../packages/cli/src/impact.ts"

test("theme module configuration accepts package entries without executing them", () => {
  for (const entry of ["manual-theme", "@manual/theme", "@manual/theme/server.js"])
    resolveTheme({ module: entry, clientModule: entry })
  for (const entry of [
    "",
    "../theme",
    "node:fs",
    "/tmp/theme",
    "https://x",
    "theme/../x",
    "theme/%2e",
    "theme//server",
    "theme?raw",
  ]) {
    assert.throws(() => resolveTheme({ module: entry }), /site.theme.module/)
    assert.throws(() => resolveTheme({ clientModule: entry }), /site.theme.clientModule/)
  }
})

test("builds a package export and lazy client from the consumer, and detects edits without lockfile changes", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "installed-theme-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pkg = join(root, "node_modules/@manual/theme")
  await mkdir(pkg, { recursive: true })
  await mkdir(join(root, "site"))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(root, "content/pages/guide/about.md"), "# About")
  await writeFile(
    join(root, "docs.config.ts"),
    'export default {site:{theme:{module:"@manual/theme",clientModule:"@manual/theme/client"}}}',
  )
  await writeFile(
    join(root, "site/theme.tsx"),
    'throw new Error("conflicting local module executed");export default {}',
  )
  const manifest = {
    name: "@manual/theme",
    type: "module",
    version: "1.0.0",
    dependencies: { "manual-theme-helper": "1.0.0" },
    exports: { ".": "./server.tsx", "./client": "./client.js" },
  }
  await writeFile(join(pkg, "package.json"), JSON.stringify(manifest))
  await writeFile(join(pkg, "server.tsx"), 'throw new Error("server active"); export default {}')
  await writeFile(
    join(pkg, "client.js"),
    'export function mountTheme(){document.title="theme-client-A"}',
  )
  const snapshot = await capture(root)
  await project(snapshot, await loadProject(root, snapshot)).compile()
  const helper = join(pkg, "node_modules/manual-theme-helper")
  await mkdir(helper, { recursive: true })
  await writeFile(
    join(helper, "package.json"),
    JSON.stringify({
      name: "manual-theme-helper",
      type: "module",
      version: "1.0.0",
      exports: "./value.js",
    }),
  )
  await writeFile(join(helper, "value.js"), 'export const suffix = "nested helper A"')
  const server =
    'import { label } from "./label.js"; import {suffix} from "manual-theme-helper"; import "./skin.css"; export default {Footer: () => <footer>{label} {suffix}</footer>}'
  await writeFile(join(pkg, "server.tsx"), server)
  await writeFile(join(pkg, "skin.css"), ".package-theme{color:red}")
  await writeFile(join(pkg, "label.js"), 'export const label="installed footer A"')
  async function build() {
    const { webCache } = await buildSite(root)
    const output = join(root, "dist/site")
    const assets = join(output, "assets")
    const scripts = await Promise.all(
      (await readdir(assets))
        .filter((name) => name.endsWith(".js"))
        .map(async (name) => [name, await readFile(join(assets, name), "utf8")] as const),
    )
    return {
      webCache,
      html: await readFile(join(output, "guide/about/index.html"), "utf8"),
      scripts,
    }
  }
  await assert.rejects(build, {
    code: "DOCS_SITE_INVALID",
    location: { source: "site/theme.tsx", field: "site.theme.module" },
  })
  await unlink(join(root, "site/theme.tsx"))
  const first = await build()
  assert.match(first.html, /installed footer A/)
  assert.match(first.html, /nested helper A/)
  const lazy = first.scripts.filter(([, code]) => code.includes("theme-client-A"))
  assert.equal(lazy.length, 1)
  assert.ok(!first.html.includes(lazy[0]![0]))
  assert.equal((await build()).webCache, "hit")
  await writeFile(join(helper, "value.js"), 'export const suffix = "nested helper B"')
  const helperEdit = await build()
  assert.equal(helperEdit.webCache, "miss")
  assert.match(helperEdit.html, /nested helper B/)
  await writeFile(join(helper, "next.js"), 'export const suffix = "changed helper export"')
  await writeFile(
    join(helper, "package.json"),
    JSON.stringify({
      name: "manual-theme-helper",
      type: "module",
      version: "1.0.0",
      exports: "./next.js",
    }),
  )
  assert.match((await build()).html, /changed helper export/)
  await writeFile(join(pkg, "label.js"), 'export const label="installed footer B"')
  await writeFile(
    join(pkg, "client.js"),
    'export function mountTheme(){document.title="theme-client-B"}',
  )
  const changes = await impact(root, { mode: "files" })
  assert.ok(JSON.stringify(changes).includes("@theme-package/@manual/theme"))
  const second = await build()
  assert.equal(second.webCache, "miss")
  assert.match(second.html, /installed footer B/)
  assert.equal(second.scripts.filter(([, code]) => code.includes("theme-client-B")).length, 1)
  await writeFile(
    join(pkg, "alternate.tsx"),
    "export default {Footer: () => <footer>alternate export</footer>}",
  )
  await writeFile(
    join(pkg, "package.json"),
    JSON.stringify({ ...manifest, exports: { ...manifest.exports, ".": "./alternate.tsx" } }),
  )
  assert.match((await build()).html, /alternate export/)
  await writeFile(
    join(root, "docs.config.ts"),
    'export default {site:{theme:{module:"@manual/theme"}}}',
  )
  const staticTheme = await build()
  assert.ok(staticTheme.scripts.every(([, code]) => !code.includes("theme-client-B")))
  await writeFile(
    join(root, "docs.config.ts"),
    'export default {site:{theme:{module:"@manual/theme/private"}}}',
  )
  await assert.rejects(build, /private/)
  await writeFile(join(root, "docs.config.ts"), "export default {}")
  await writeFile(
    join(root, "site/theme.tsx"),
    `import base from "@manual/theme"
    import { defineTheme } from "@docs-sdk-dev/solid/theme"
    export default defineTheme({
      extends: base,
      slots: { "article.before": () => <p>Local article</p> },
    })`,
  )
  const composed = await build()
  assert.match(composed.html, /alternate export/)
  assert.match(composed.html, /Local article/)
  assert.equal((await build()).webCache, "hit")
  await writeFile(
    join(pkg, "local-next.tsx"),
    "export default {Footer: () => <footer>next export under local theme</footer>}",
  )
  await writeFile(
    join(pkg, "package.json"),
    JSON.stringify({ ...manifest, exports: { ...manifest.exports, ".": "./local-next.tsx" } }),
  )
  const next = await build()
  assert.equal(next.webCache, "miss")
  assert.match(next.html, /next export under local theme/)
  assert.match(next.html, /Local article/)
})

test("workspace theme capture excludes its own immutable Docs Site publications and retains distribution files", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "linked-theme-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const workspace = join(root, "packages/theme")
  const name = "linked-theme"
  const release = "a".repeat(64)
  await mkdir(join(root, "node_modules"), { recursive: true })
  await mkdir(join(workspace, "dist/revisions", release), { recursive: true })
  await writeFile(
    join(workspace, "package.json"),
    JSON.stringify({ name, version: "1.0.0", exports: "./dist/theme.js" }),
  )
  await writeFile(join(workspace, "dist/theme.js"), "export default {}")
  await writeFile(join(workspace, "dist/revisions", release, "index.html"), "published")
  await symlink("revisions/" + release, join(workspace, "dist/site"), "dir")
  await symlink(workspace, join(root, "node_modules", name), "dir")
  const captured = await captureThemePackage(root, name)
  assert.deepEqual([...captured!.files.keys()], ["dist/theme.js", "package.json"])
})

test("a scoped theme reports ambiguous physical owners and unreferenced companions", async (t) => {
  const root = await mkdtemp(resolve(".docs-sdk/scoped-owner-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = join(root, "content/pages/guide")
  await mkdir(guide, { recursive: true })
  await writeFile(join(guide, "start.md"), "# First")
  const module = 'export default { slots: { "article.after": () => "Themed" } }'
  await writeFile(join(guide, "unused.theme.tsx"), module)
  await assert.rejects(buildSite(root), {
    code: "DOCS_SITE_INVALID",
    message: /no matching document file or named reference/,
    location: { source: "content/pages/guide/unused.theme.tsx", field: "theme" },
  })
  await rm(join(guide, "unused.theme.tsx"))
  await writeFile(join(guide, "start.mdx"), "---\nid: second\nslug: second\n---\n# Second")
  await writeFile(join(guide, "start.theme.tsx"), module)
  await assert.rejects(buildSite(root), {
    code: "DOCS_SITE_INVALID",
    message: /start\.md, content\/pages\/guide\/start\.mdx/,
    location: { source: "content/pages/guide/start.theme.tsx", field: "theme" },
  })
})
