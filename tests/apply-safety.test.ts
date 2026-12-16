import test from "node:test"
import assert from "node:assert/strict"
import { fork } from "node:child_process"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { randomUUID } from "node:crypto"
import { hostname } from "node:os"
import { withSourceLock } from "../packages/node/src/source-write.ts"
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
    await cp("bun.lock", resolve(fixture, "bun.lock"))
    await writeFile(resolve(fixture, "package.json"), '{"type":"module"}')
    await writeFile(resolve(fixture, "order.json"), "{}\n")
    await writeFile(
      resolve(fixture, "docs.config.ts"),
      `import { inlineSource } from "@docs-sdk-dev/core/sources"
      export default { collections: [{
        id: "components",
        scope: "components",
        templateConfig: "order.json",
        from: inlineSource(() => [{ id: "button", title: "Button", data: {} }]),
        template: { id: "reference", source: "docs.config.ts", sections: ["examples", "props"].map(id => ({
          id, build: () => ({ markdown: id })
        })) }
      }] }`,
    )
    const details = await inspect(fixture, "components")
    const target = resolve(fixture, details.editable!.file)
    const original = await readFile(target, "utf8")
    const unchanged = async (why: string) => {
      assert.equal(await readFile(target, "utf8"), original, `${why}: the target is untouched`)
      assert.deepEqual(
        (await readdir(dirname(target))).filter((name) => name.startsWith(".template-")),
        [],
        `${why}: no temporary file is left`,
      )
    }
    const request = {
      schemaVersion: 1 as const,
      binding: "components",
      expectedSnapshot: details.snapshot,
      operation: { type: "section.move" as const, section: "props", before: "examples" },
    }

    const malformed = await plan(fixture, {
      ...request,
      schemaVersion: 2,
    } as unknown as typeof request)
    assert.deepEqual(
      [malformed.status, malformed.diagnostics?.[0]?.code],
      ["invalid", "DOCS_TEMPLATE_INVALID_CONFIG"],
    )

    const proposed = await plan(fixture, request)
    if (proposed.status !== "ready" || !("planId" in proposed) || !proposed.planId)
      throw new Error(JSON.stringify(proposed))
    const id = proposed.planId

    await assert.rejects(apply(fixture, "not-a-plan-id"), {
      code: "DOCS_PLAN_UNKNOWN",
      message: /valid plan ID/,
    })
    await assert.rejects(apply(fixture, "0".repeat(64)), {
      code: "DOCS_PLAN_UNKNOWN",
      message: /unavailable/,
    })
    await unchanged("unknown plans")

    // A saved plan is addressed by the digest of its bytes, so editing it (say, to point at another candidate) is refused.
    const saved = resolve(fixture, ".docs-sdk/plans", `${id}.json`)
    const bytes = await readFile(saved, "utf8")
    await writeFile(saved, bytes.replace(/"candidate":"/, '"candidate":"x'))
    await assert.rejects(apply(fixture, id), {
      code: "DOCS_PLAN_UNKNOWN",
      message: /digest does not match/,
    })
    await writeFile(saved, bytes)
    await unchanged("an altered plan")

    const lock = resolve(fixture, ".docs-sdk/template.lock")
    await writeFile(lock, "")
    await assert.rejects(apply(fixture, id), {
      code: "DOCS_WRITE_CONFLICT",
      message: /holds the project source lock/,
    })
    await rm(lock)
    await unchanged("a held lock")

    await writeFile(target, original.replace(/\n$/, "\n\n"))
    await assert.rejects(apply(fixture, id), {
      code: "DOCS_WRITE_CONFLICT",
      message: /changed after planning/,
    })
    await writeFile(target, original)
    await unchanged("a changed target")
    await rm(target)
    await assert.rejects(apply(fixture, id), {
      code: "DOCS_WRITE_CONFLICT",
      location: { source: details.editable!.file },
    })
    await writeFile(target, original)

    assert.equal(
      (await apply(fixture, id)).status,
      "applied",
      "the same plan applies once nothing stands in its way",
    )
    const journals = resolve(fixture, ".docs-sdk/refactors")
    const names = await readdir(journals)
    assert.equal(names.length, 1)
    const [journal] = names
    const recorded = JSON.parse(await readFile(resolve(journals, journal!), "utf8")) as {
      state: string
      snapshot: string
      files: unknown[]
    }
    assert.equal(recorded.state, "applied")
    assert.equal(recorded.snapshot, details.snapshot)
    assert.deepEqual(recorded.files, [
      {
        file: details.editable!.file,
        before: Buffer.from(original).toString("base64"),
        after: (await readFile(target)).toString("base64"),
        encoding: "base64",
      },
    ])
    assert.equal((await apply(fixture, id)).status, "already_current")
    assert.deepEqual(await readdir(journals), names)
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test("apply writes only to a regular project JSON file: no escaping the project by path or symlink", async () => {
  const { projectPath } = await import("../packages/node/src/project.ts")
  const { mkdtemp: temp, symlink: link } = await import("node:fs/promises")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await temp(resolve(".docs-sdk/guard-"))
  const outside = await temp(resolve(".docs-sdk/outside-"))
  try {
    await mkdir(resolve(root, "content/templates"), { recursive: true })
    await writeFile(resolve(root, "content/templates/ok.json"), "{}")
    await writeFile(resolve(root, "content/notes.md"), "Not JSON.")
    await mkdir(resolve(root, "content/folder.json"))
    await writeFile(resolve(outside, "secret.json"), "{}")
    await link(resolve(outside, "secret.json"), resolve(root, "content/templates/linked.json"))
    await link(outside, resolve(root, "content/away"))
    assert.equal(
      await projectPath(root, "content/templates/ok.json"),
      resolve(root, "content/templates/ok.json"),
    )
    for (const file of [
      "../outside.json",
      resolve(root, "content/templates/ok.json"),
      "content/../content/templates/ok.json",
      "content/notes.md",
      "content/folder.json",
      "content/templates/linked.json",
      "content/away/secret.json",
    ])
      await assert.rejects(
        projectPath(root, file),
        { code: "DOCS_WRITE_CONFLICT", message: /registered project JSON file/ },
        file,
      )
  } finally {
    await rm(root, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  }
})

test("the source lock excludes concurrent writers and safely recovers a killed owner", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/source-lock-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const script = resolve(root, "hold.mjs")
  const implementation = pathToFileURL(resolve("packages/node/src/source-write.ts")).href
  await writeFile(
    script,
    `
    import { withSourceLock } from ${JSON.stringify(implementation)}
    await withSourceLock(process.argv[2], async () => {
      process.send("held")
      await new Promise(() => setInterval(() => {}, 1_000))
    })
  `,
  )
  const child = fork(script, [root], {
    execArgv: ["--import", "tsx"],
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  })
  const exited = once(child, "exit")
  try {
    const ready = await Promise.race([
      once(child, "message").then(([message]) => message as unknown),
      exited.then(() => "exit"),
    ])
    assert.equal(ready, "held")
    await assert.rejects(
      withSourceLock(root, async () => assert.fail("concurrent writer entered")),
      {
        code: "DOCS_WRITE_CONFLICT",
        message: new RegExp("PID " + child.pid),
      },
    )
  } finally {
    child.kill("SIGKILL")
    await exited
  }

  const lock = resolve(root, ".docs-sdk/template.lock")
  const [file] = await readdir(lock)
  const path = resolve(lock, file!)
  const original = await readFile(path, "utf8")
  await writeFile(path, JSON.stringify({ pid: child.pid, host: hostname(), token: randomUUID() }))
  await assert.rejects(
    withSourceLock(root, async () => assert.fail("invalid owner accepted")),
    {
      code: "DOCS_WRITE_CONFLICT",
    },
  )
  assert.equal((await readdir(lock)).length, 1)
  await writeFile(path, original)

  assert.equal(await withSourceLock(root, async () => "recovered"), "recovered")
  await assert.rejects(readdir(lock), { code: "ENOENT" })
  assert.equal(await withSourceLock(root, async () => "next request"), "next request")
})
