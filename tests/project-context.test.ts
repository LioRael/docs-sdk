import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, mkdir, rm, symlink, writeFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { inferProjectContext, projectPreferences } from "@docs-sdk-dev/core/project-context"
import { parseCommand } from "@docs-sdk-dev/cli"
import { connectProject } from "../packages/cli/src/project-context.ts"

test("project context exposes only recognized choices and version ranges", () => {
  const parsed = inferProjectContext({
    name: "internal-api",
    scripts: { prepare: "exit 42" },
    packageManager: "bun@1.4.4",
    dependencies: {
      next: "16.0.0",
      react: "^19.0.0",
      tailwindcss: "file:/private",
      hidden: "1.0.0",
    },
    devDependencies: { typescript: "~6.0.3", vite: "git+https://token@example.com/app.git" },
  })
  assert.deepEqual(parsed.context, {
    framework: "react",
    integration: "next",
    packageManager: "bun",
    css: "tailwind",
    language: "typescript",
  })
  assert.deepEqual(parsed.dependencies, { next: "16.0.0", react: "^19.0.0", typescript: "~6.0.3" })
  assert.doesNotMatch(JSON.stringify(parsed), /internal|private|hidden|token|prepare/)
  assert.equal(projectPreferences(parsed.context, { framework: "solid" }).integration, undefined)
  const ambiguous = inferProjectContext({ dependencies: { react: "19", "solid-js": "2" } })
  assert.equal(ambiguous.context.framework, undefined)
  assert.equal(ambiguous.warnings.length, 1)
  assert.throws(() => inferProjectContext([]))
  assert.deepEqual(
    parseCommand("context", ["query", '{"framework":"solid"}', "--project", "store"]),
    {
      operation: "docs.context",
      input: { query: "query", project: "store", context: { framework: "solid" } },
    },
  )
  assert.throws(() => parseCommand("context", ["query", "--project", "store", "--page", "/foo"]))
})

test("connect scopes local reads and previews a link and diff without changing the app", async (t) => {
  const temp = await mkdtemp(join(tmpdir(), "docs-connect-"))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const root = join(temp, "workspace")
  const app = join(root, "apps/shop")
  await mkdir(join(app, "src/app"), { recursive: true })
  await mkdir(join(root, "node_modules/next"), { recursive: true })
  await writeFile(
    join(root, "node_modules/next/package.json"),
    JSON.stringify({ name: "next", version: "16.1.0" }),
  )
  await writeFile(join(root, "pnpm-lock.yaml"), "")
  await writeFile(join(app, "tsconfig.json"), "{}")
  await writeFile(join(app, "package.json"), JSON.stringify({ dependencies: { next: "^16.0.0" } }))
  const input = { from: "apps/shop", guide: "start" }
  const before = await readdir(app)
  const result = await connectProject({ root }, input)
  assert.equal(result.context.router, "app")
  assert.equal(result.context.language, "typescript")
  assert.deepEqual(result.installed, { next: "16.1.0" })
  const url = new URL(result.url)
  assert.equal(url.searchParams.get("pm"), "pnpm")
  assert.equal(url.searchParams.get("ctx.integration"), "next")
  assert.doesNotMatch(result.url, /16\.1|apps\/shop/)
  assert.ok("diff" in result)
  assert.match(result.diff, /pnpm install/)
  assert.deepEqual(await readdir(app), before)
  const overridden = await connectProject({ root }, { ...input, context: { framework: "solid" } })
  assert.equal(overridden.context.router, undefined)
  assert.equal(overridden.context.integration, undefined)
  await assert.rejects(connectProject({ root }, { ...input, url: "javascript:alert(1)" }))
  await assert.rejects(connectProject({ root }, { ...input, guide: "../bad" }))
  await mkdir(join(app, "content/pages/guide"), { recursive: true })
  await writeFile(join(app, "content/pages/guide/start.md"), "Keep")
  await assert.rejects(connectProject({ root }, input), /already exists/)
  await symlink(temp, join(root, "external"))
  await assert.rejects(connectProject({ root }, { from: "external" }), /inside the project/)
})
