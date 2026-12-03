import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { verifyExample } from "../packages/cli/src/verify-example.js"

test("example verifier denies before accessing the project, cleans isolated checks and distinguishes unavailable evidence", async (t) => {
  await assert.rejects(
    verifyExample(
      "/missing-example-project",
      { id: "x", source: "x.ts" },
      { allowProjectCode: false, checks: ["types"] },
    ),
    { code: "DOCS_PROJECT_CODE_DENIED" },
  )
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/verifier-unit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "Bundler",
        noImplicitAny: false,
        skipLibCheck: true,
      },
    }),
  )
  const example = { id: "demo", source: "demo.ts", export: "Counter" }
  await writeFile(join(root, "demo.ts"), 'export function Counter() { return "hello" }\n')
  const run = (checks: readonly ("build" | "render" | "types")[], name = example.export) =>
    verifyExample(root, { ...example, export: name }, { allowProjectCode: true, checks })
  const good = await run(["types", "render"])
  assert.deepEqual(
    good.checks.map((x) => x.status),
    ["passed", "skipped"],
    JSON.stringify(good),
  )
  assert.match(good.environment.typescript, /^\d+\./)
  const bad = await run(["types", "build"], "Missing")
  assert.deepEqual(
    bad.checks.map((x) => x.status),
    ["failed", "failed"],
    JSON.stringify(bad),
  )
  for (const check of bad.checks) assert.match(check.detail, /Missing/)
  await assert.rejects(
    verifyExample(root, example, {
      allowProjectCode: true,
      checks: ["build"],
      signal: AbortSignal.timeout(75),
    }),
    { name: "TimeoutError" },
  )
  assert.deepEqual(await readdir(join(root, ".docs-sdk")), [])
})
