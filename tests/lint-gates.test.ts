import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { copyFile, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { test } from "node:test"

test("Bun lint rejects untracked Solid reads and unsafe TypeScript assignments", async (t) => {
  const cwd = await mkdtemp(join(await realpath(tmpdir()), "docs-sdk-lint-contract-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(cwd, "node_modules"), "junction")
  await copyFile(".oxlintrc.json", join(cwd, ".oxlintrc.json"))
  const samples = {
    solid: "packages/solid/src/probe.tsx",
    core: "packages/core/src/markdown-probe.ts",
  }
  for (const file of Object.values(samples))
    await mkdir(join(cwd, dirname(file)), { recursive: true })
  await writeFile(
    join(cwd, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { jsx: "preserve" } }),
  )
  const solid = (body: string) =>
    `import { createSignal } from "solid-js"
     export function Probe() {
       const [value, setValue] = createSignal(1)
       ${body}
     }`
  const lint = () =>
    spawnSync(
      "bun",
      [
        "lint",
        "--no-script",
        "--config",
        join(cwd, ".oxlintrc.json"),
        "--format",
        "json",
        ...Object.values(samples),
      ],
      { cwd, encoding: "utf8" },
    )
  await writeFile(
    join(cwd, samples.solid),
    solid("const frozen = value(); setValue(2); return <button>{frozen}</button>"),
  )
  await writeFile(join(cwd, samples.core), "export const data: string = JSON.parse('1')")
  const failing = lint()
  assert.equal(failing.status, 1, failing.stderr || failing.stdout)
  assert.match(failing.stdout, /solid\(reactivity\)/)
  assert.match(failing.stdout, /solid\(no-write-in-pure-computation\)/)
  assert.match(failing.stdout, /typescript\(no-unsafe-assignment\)/)
  await writeFile(
    join(cwd, samples.solid),
    solid("return <button onClick={() => setValue(2)}>{value()}</button>"),
  )
  await writeFile(
    join(cwd, samples.core),
    "const parsed: unknown = JSON.parse('1'); export const data = typeof parsed === 'string' ? parsed : ''",
  )
  const passing = lint()
  assert.equal(passing.status, 0, passing.stderr || passing.stdout)
})
