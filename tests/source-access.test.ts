import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:http"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { promisify } from "node:util"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createPageAssemblyCache } from "../packages/node/src/project.ts"

test("an authorized pinned HTTP source shares extraction across generations, invalidates both consumers and cancels an unpublished candidate", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-source-access-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n")
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
  let payload = "first",
    requests = 0
  let hold: (() => void) | undefined
  const server = createServer((_request, response) => {
    requests++
    if (hold) {
      hold()
      return
    }
    response.end(JSON.stringify(payload))
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const spec = { kind: "http-json", url: "http://127.0.0.1:" + address.port + "/data" }
  const settings = (external: string[], timeoutMs?: number) =>
    writeFile(
      join(root, "docs.sources.json"),
      JSON.stringify({
        schemaVersion: 1,
        sources: { articles: spec },
        access: { authority: "project-reader", external, timeoutMs },
      }),
    )
  await settings(["articles"])
  const log = join(root, ".counts.log")
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { appendFileSync } from "node:fs"
    import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"
    const log = (event) => appendFileSync(${JSON.stringify(log)}, event + "\\n")
    const upstream = defineSource({ sourceId: "feed", cache: { version: "1", inputs: "context" }, async load({read}) {
      log("feed")
      const input = await read.external("articles")
      return { facts: [{ id: "example-data:feed/input", type: "example-data", data: JSON.parse(input.text), provenance: [{ source: "sources/articles/snapshot.json", revision: input.revision }] }] }
    } })
    const summaries = defineSource({ id: "summaries", cache: { version: "1", inputs: "context" },
      async discover(ctx) {
        log("source")
        const value = (await ctx.readSource(upstream)).facts[0].data
        if (value === "slow") await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, 1500)
          ctx.signal?.addEventListener("abort", () => { clearTimeout(timer); log("cancelled"); reject(Error("stopped")) }, { once: true })
        })
        if (value === "fail") throw Error("source fixture failed")
        return [{ id: "summary", source: "sources/articles/snapshot.json", value }]
      }, extract: row => row.value,
    })
    export default { sources: [upstream], collections: ["summary", "copy"].map(id => defineCollection({ id, from: summaries })) }
  `,
  )
  const run = promisify(execFile)
  const cli = (...args: string[]) =>
    run(process.execPath, [resolve("packages/cli/dist/cli.js"), ...args], { cwd: root })
  await cli("sources", "sync", "articles")
  const assemblies = createPageAssemblyCache()
  const build = (authority = "tenant-a", signal?: AbortSignal) =>
    buildSite(
      root,
      undefined,
      assemblies,
      {},
      {
        sourceAccess: { authority, external: ["articles"] },
        signal,
      },
    )
  const counts = async () => (await readFile(log, "utf8")).trim().split("\n")
  const first = await build()
  await build()
  assert.deepEqual(await counts(), ["feed", "source"])
  await build("tenant-b")
  assert.deepEqual(await counts(), ["feed", "source", "feed", "source"])
  payload = "second"
  await cli("sources", "sync", "articles")
  const second = await build("tenant-b")
  assert.notEqual(second.inventoryRevision, first.inventoryRevision)
  assert.deepEqual((await counts()).slice(4), ["feed", "source"])
  const current = () => readFile(join(root, second.directory, "artifacts.json"), "utf8")
  const previous = await current()
  await assert.rejects(
    buildSite(
      root,
      undefined,
      assemblies,
      {},
      {
        sourceAccess: { authority: "tenant-b", external: [] },
      },
    ),
    { code: "DOCS_SOURCE_PERMISSION" },
  )
  assert.equal(await current(), previous)
  payload = "fail"
  await cli("sources", "sync", "articles")
  await assert.rejects(build("tenant-b"), /source fixture failed/)
  await assert.rejects(build("tenant-b"), /source fixture failed/)
  assert.equal((await counts()).filter((event) => event === "feed").length, 6)
  assert.equal((await counts()).filter((event) => event === "source").length, 5)
  assert.equal(await current(), previous)
  payload = "slow"
  await cli("sources", "sync", "articles")
  await settings(["articles"], 150)
  await assert.rejects(
    cli("build"),
    (error: { stderr: string }) =>
      JSON.parse(error.stderr.trim().split("\n").at(-1)!).diagnostics[0].code ===
      "DOCS_SOURCE_CANCELLED",
  )
  assert.equal(await current(), previous)
  assert.ok((await counts()).includes("cancelled"))
  await settings([])
  await assert.rejects(cli("sources", "sync", "articles"), (error: { stderr: string }) =>
    error.stderr.includes("DOCS_SOURCE_PERMISSION"),
  )
  await assert.rejects(cli("sources", "inspect"), (error: { stderr: string }) =>
    error.stderr.includes("DOCS_SOURCE_PERMISSION"),
  )
  assert.equal(requests, 4)
  await settings(["articles"])
  const lockfile = join(root, "articles.http-lock.json")
  const pinned = await readFile(lockfile, "utf8")
  const waiting = new Promise<void>((resolve) => {
    hold = resolve
  })
  const task = spawn(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "sources", "sync", "articles"],
    { cwd: root },
  )
  let errors = ""
  task.stderr.on("data", (chunk) => {
    errors += chunk
  })
  const done = once(task, "close")
  await waiting
  task.kill("SIGINT")
  assert.equal((await done)[0], 1, errors)
  assert.match(errors, /DOCS_SOURCE_CANCELLED/)
  assert.equal(await readFile(lockfile, "utf8"), pinned)
  hold = undefined
  payload = "recovered"
  await cli("sources", "sync", "articles")
  const inspected = JSON.parse((await cli("sources", "inspect")).stdout) as {
    sources: { adapter: string; reads: { revision: string }[] }[]
  }
  assert.equal(
    inspected.sources.find((row) => row.adapter === "summaries")!.reads[0].revision,
    JSON.parse(await readFile(lockfile, "utf8")).sha256,
  )
  assert.equal(requests, 6)
})
