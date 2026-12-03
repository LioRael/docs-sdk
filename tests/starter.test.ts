import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

test("starter creates a standalone layout and refuses to overwrite it", async () => {
  const target = await mkdtemp(join(tmpdir(), "docs-sdk-starter-"))
  const generate = () =>
    execFileSync(process.execPath, ["--import", "tsx", "scripts/starter.ts", target], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
  try {
    assert.deepEqual(JSON.parse(generate()), { directory: target })
    const project = await readFile(join(target, "docs.config.ts"), "utf8")
    assert.match(project, /componentReference/)
    assert.match(
      await readFile(join(target, "packages/solid/src/component-reference.ts"), "utf8"),
      /export function componentReference/,
    )
    assert.match(
      await readFile(join(target, "content/templates/components.json"), "utf8"),
      /"order"/,
    )
    execFileSync("bun", ["install", "--frozen-lockfile", "--lockfile-only", "--offline"], {
      cwd: target,
      stdio: "pipe",
    })
    assert.doesNotMatch(await readFile(join(target, "bun.lock"), "utf8"), /"apps\/web"/)
    // A new project tells agents where the installed version's documentation and skill are.
    const agents = await readFile(join(target, "AGENTS.md"), "utf8")
    for (const path of ["llms.txt", "docs/index.md", "skills/docs-sdk/SKILL.md"]) {
      assert.ok(agents.includes(`node_modules/@docs-sdk-dev/cli/${path}`), path)
      await readFile(join(target, "packages/cli", path), "utf8")
    }
    assert.throws(generate, /Starter destination must be empty/)
    assert.equal(await readFile(join(target, "docs.config.ts"), "utf8"), project)
  } finally {
    await rm(target, { recursive: true, force: true })
  }
})
