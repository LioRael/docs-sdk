import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createConnection } from "node:net"
import { join, resolve } from "node:path"
import test from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { servePreview } from "../packages/cli/src/dev.ts"

test("a plain Markdown directory builds without initialization and keeps relative file links and sources", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/plain-guide-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "Tutorials"))
  await writeFile(
    join(root, "README.md"),
    "# My handbook\n\nRead [the overview](Tutorials/First%20steps.md).\n",
  )
  await writeFile(join(root, "Tutorials/First steps.md"), "# First steps\n\nRead the setup.\n")
  await writeFile(
    join(root, "Tutorials/meta.ts"),
    'export default {title:"Learning path",pages:["First steps"]} as const',
  )
  await writeFile(join(root, "AGENTS.md"), "Editing instructions")
  const result = await execute(root, { operation: "docs.build" })
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  const manifest = JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")) as {
    documents: { route: string }[]
    navigationTitles: Record<string, string>
  }
  assert.deepEqual(manifest.documents.map((p: { route: string }) => p.route).sort(), [
    "/guide/",
    "/guide/tutorials/first-steps/",
  ])
  assert.match(
    await readFile(join(root, "dist/site/guide/index.html"), "utf8"),
    /href="\/guide\/tutorials\/first-steps\/"/,
  )
  assert.equal(manifest.navigationTitles["guide/tutorials"], "Learning path")
  assert.doesNotMatch(
    await readFile(join(root, "dist/site/guide/index.html"), "utf8"),
    /data-docs-nav="primary"|data-slot="docs-sidebar"/,
  )
  assert.ok(JSON.stringify(manifest.documents).includes("Tutorials/First steps.md"))
  const preview = await servePreview(root, { port: 0 })
  // Chromium can open a second TCP connection without sending a request.
  const idle = createConnection(Number(new URL(preview.url).port), "127.0.0.1")
  t.after(() => {
    idle.destroy()
  })
  try {
    await once(idle, "connect")
    const legacy = await fetch(preview.url + "guide/index/")
    assert.match(await legacy.text(), /<meta http-equiv="refresh" content="0; url=\/guide\/">/)
    const page = await (await fetch(preview.url + "guide/")).text()
    assert.match(page, /My handbook/)
    assert.doesNotMatch(page, /data-docs-dev-inspect|__docs\/events/)
    assert.equal((await fetch(preview.url + "missing/")).status, 404)
  } finally {
    const closed = await Promise.race([
      preview.close().then(() => true),
      delay(3000, false, { ref: false }),
    ])
    assert.ok(closed, "preview shutdown waited for a speculative browser connection")
  }
  const doctor = await execute(root, parseCommand("doctor", [])!, ["read"], false)
  assert.ok((doctor.result as { published: boolean }).published)
  assert.equal(parseCommand("sync", ["upstream"])?.operation, "sources.sync")
  assert.equal(parseCommand("audit", [])?.operation, "docs.audit")
  assert.equal(parseCommand("upgrade", ["source", "layout"])?.operation, "registry.source.preview")
  const initialized = join(root, "new-project")
  const cli = resolve("packages/cli/dist/cli.js")
  const receipt = JSON.parse(
    execFileSync(
      process.execPath,
      [cli, "init", initialized, "--renderer", "react", "--components"],
      { encoding: "utf8" },
    ),
  ) as { files: string[] }
  assert.ok(receipt.files.includes("package.json"))
  assert.match(
    await readFile(join(initialized, "docs.config.ts"), "utf8"),
    /componentDocs\(\{ framework: "react"/,
  )
  assert.equal(
    JSON.parse(await readFile(join(initialized, "package.json"), "utf8")).scripts.dev,
    "docs dev",
  )
  assert.throws(() => execFileSync(process.execPath, [cli, "init", initialized], { stdio: "pipe" }))
})
