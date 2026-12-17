import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"

test("Git Sync plans capture navigation, pinned attachments and hint contents and support a reviewed, non-destructive revert", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/gitbook-migration-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function file(name: string, text: string | Buffer) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), text)
  }
  await file(
    ".gitbook.yaml",
    "root: ./book/\nstructure:\n  summary: TOC.md\n  readme: README.md\nredirects:\n  setup: guide/install.md\n",
  )
  await file(
    "book/TOC.md",
    '# Contents\n\n* [Overview](README.md)\n\n## Guide\n* [Install](guide/install.md "Installation")\n  * [Troubleshooting](guide/trouble.md)\n* [Unsupported](bad.md)\n',
  )
  const intro = "# Introduction\n\n[Install](guide/install.md#custom-anchor)\n"
  await file("book/README.md", intro)
  await file(
    "book/guide/install.md",
    '# Install\n\n## Set up {#custom-anchor}\n\n{% hint style="warning" %}\nCheck [the guide](trouble.md).\n{% endhint %}\n\n![Screenshot](../.gitbook/assets/example.png)\n',
  )
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/UZsAAAAASUVORK5CYII=",
    "base64",
  )
  await file("book/.gitbook/assets/example.png", png)
  await file("book/guide/trouble.md", '# Troubleshooting\n\n```md\n{% hint style="info" %}\n```')
  await file("book/private.md", "# Unlisted\nConfidential")
  await file("book/bad.md", '# Dynamic\n\n{% embed url="external" %}')
  const command = (...args: string[]) =>
    parseCommand("migrate", ["gitbook", "--scope", "kb", "--source-base", "/handbook", ...args])!
  const config = await readFile(join(root, ".gitbook.yaml"), "utf8")
  await file(".gitbook.yaml", config.replace("TOC.md", "MISSING.md"))
  assert.equal(
    (await execute(root, command("--preview"))).diagnostics[0]?.code,
    "DOCS_MIGRATION_SOURCE",
  )
  await file(".gitbook.yaml", config)
  const inspect = await execute(root, command("--preview"))
  assert.equal(inspect.status, "ok", JSON.stringify(inspect.diagnostics))
  const plan = inspect.result as {
    planRevision: string
    summary: { pages: number; ready: number }
    diagnostics: { code: string; line: number }[]
  }
  assert.deepEqual([plan.summary.pages, plan.summary.ready], [4, 3])
  assert.ok(plan.diagnostics.some((row) => row.code === "MIGRATE_DIRECTIVE" && row.line === 3))
  const review = ["--expected-plan", plan.planRevision]
  await file("book/.gitbook/assets/example.png", Buffer.from("changed"))
  assert.equal(
    (await execute(root, command("--write", ...review))).diagnostics[0]?.code,
    "DOCS_PLAN_STALE",
  )
  await file("book/.gitbook/assets/example.png", png)
  assert.equal((await execute(root, command("--write", ...review))).status, "ok")
  await file(
    "docs.config.ts",
    'import {migratedAssets,migratedNavigation,migratedRedirects} from "./content/pages/kb/redirects.ts"\nexport default {sources:[migratedAssets],redirects:migratedRedirects,site:{navigation:{views:{sidebar:migratedNavigation}}}}',
  )
  const build = await execute(root, { operation: "docs.build" })
  assert.equal(build.status, "ok", JSON.stringify(build.diagnostics))
  const html = await readFile(join(root, "dist/site/kb/guide/install/index.html"), "utf8")
  assert.ok(
    html.includes('id="custom-anchor"') &&
      html.includes("<strong>warning</strong>") &&
      html.includes('href="/kb/guide/trouble/"'),
  )
  const img = /src="(\/gitbook-assets\/[^"]+)"/.exec(html)![1]!
  assert.deepEqual(await readFile(join(root, "dist/site", img)), png)
  assert.ok(
    (await readFile(join(root, "dist/site/handbook/setup/index.html"), "utf8")).includes(
      "/kb/guide/install/",
    ),
  )
  const manifest = JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")) as {
    documents: unknown[]
    navigationViews: unknown
  }
  assert.equal(manifest.documents.length, 3)
  assert.ok(JSON.stringify(manifest.navigationViews).includes("Installation"))
  const generated = "content/pages/kb/readme.md"
  const prior = await readFile(join(root, generated), "utf8")
  await file(generated, prior + "Handwritten edit.")
  assert.equal(
    (await execute(root, command("--undo", ...review))).diagnostics[0]?.code,
    "DOCS_WRITE_CONFLICT",
  )
  await file(generated, prior)
  const reverted = await execute(root, command("--undo", ...review))
  assert.equal(reverted.status, "ok", JSON.stringify(reverted.diagnostics))
  await assert.rejects(readFile(join(root, generated)), { code: "ENOENT" })
  assert.equal(await readFile(join(root, "book/README.md"), "utf8"), intro)
})
