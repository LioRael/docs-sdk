import test from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { apply, inspect, plan } from "../packages/cli/src/templates.ts"

/**
 * Apply refuses every way a write could go wrong, and each refusal leaves the target file exactly as it was. The
 * workflow test covers stale plans and concurrent applies; these are the remaining refusals.
 */
test("apply refuses malformed requests, unknown or altered plans, a held lock and a changed target, without writing", async () => {
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const fixture = await mkdtemp(resolve(source, ".docs-sdk/apply-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock"].map(file => cp(resolve(source, file), resolve(fixture, file), { recursive: true })))
    await symlink(resolve(source, "node_modules"), resolve(fixture, "node_modules"), "dir")
    const details = await inspect(fixture, "components")
    const target = resolve(fixture, details.editable!.file)
    const original = await readFile(target, "utf8")
    const unchanged = async (why: string) => {
      assert.equal(await readFile(target, "utf8"), original, `${why}: the target is untouched`)
      assert.deepEqual((await readdir(dirname(target))).filter(name => name.startsWith(".template-")), [], `${why}: no temporary file is left`)
    }
    const request = { schemaVersion: 1 as const, binding: "components", expectedSnapshot: details.snapshot,
      operation: { type: "section.move" as const, section: "props", before: "examples" } }

    const malformed = await plan(fixture, { ...request, schemaVersion: 2 } as unknown as typeof request)
    assert.deepEqual([malformed.status, malformed.diagnostics?.[0]?.code], ["invalid", "DOCS_TEMPLATE_INVALID_CONFIG"])

    const proposed = await plan(fixture, request)
    if (proposed.status !== "ready" || !("planId" in proposed) || !proposed.planId) throw new Error(JSON.stringify(proposed))
    const id = proposed.planId

    await assert.rejects(apply(fixture, "not-a-plan-id"), { code: "DOCS_PLAN_UNKNOWN", message: /valid plan ID/ })
    await assert.rejects(apply(fixture, "0".repeat(64)), { code: "DOCS_PLAN_UNKNOWN", message: /unavailable/ })
    await unchanged("unknown plans")

    // A saved plan is addressed by the digest of its bytes, so editing it (say, to point at another candidate) is refused.
    const saved = resolve(fixture, ".docs-sdk/plans", `${id}.json`)
    const bytes = await readFile(saved, "utf8")
    await writeFile(saved, bytes.replace(/"candidate":"/, '"candidate":"x'))
    await assert.rejects(apply(fixture, id), { code: "DOCS_PLAN_UNKNOWN", message: /digest does not match/ })
    await writeFile(saved, bytes)
    await unchanged("an altered plan")

    const lock = resolve(fixture, ".docs-sdk/template.lock")
    await writeFile(lock, "")
    await assert.rejects(apply(fixture, id), { code: "DOCS_WRITE_CONFLICT", message: /holds the project lock/ })
    await rm(lock)
    await unchanged("a held lock")

    await writeFile(target, original.replace(/\n$/, "\n\n"))
    await assert.rejects(apply(fixture, id), { code: "DOCS_WRITE_CONFLICT", message: /changed after planning/ })
    await writeFile(target, original)
    await unchanged("a changed target")

    assert.equal((await apply(fixture, id)).status, "applied", "the same plan applies once nothing stands in its way")
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})
