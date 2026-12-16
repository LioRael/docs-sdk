import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createRequire } from "node:module"
import { canonicalJson } from "@docs-sdk-dev/core"
import { capture, digest, loadProject, snapshotSourceMap } from "../packages/node/src/project.ts"

test("saved example verification requires the captured environment, inputs, declaration and exact variant", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/verify-evidence-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const name = "DOCS_EXAMPLE_TEST_ENVIRONMENT"
  const previous = process.env[name]
  t.after(() => {
    if (previous === undefined) delete process.env[name]
    else process.env[name] = previous
  })
  process.env[name] = "one"
  const put = (file: string, text: string) => writeFile(resolve(root, file), text)
  await put("package.json", '{"type":"module"}')
  await put(
    "docs.inputs.json",
    JSON.stringify({
      schemaVersion: 1,
      include: ["report.json", "sample.ts"],
      environment: [name],
    }),
  )
  await put("sample.ts", "export default () => 42")
  await put(
    "docs.config.ts",
    `
    import { defineExample } from "@docs-sdk-dev/core"
    import { exampleVerificationSource } from "@docs-sdk-dev/cli/example-verification"
    const examples = [defineExample({id:"demo",markdown:"Demo",verify:{types:true},variants:
      ["react","solid"].map(framework => ({when:{framework},execution:{framework},source:"sample.ts"}))})]
    export default {examples, sources:[exampleVerificationSource({examples,report:"report.json"})]}
  `,
  )
  const states = async () => {
    const definition = await loadProject(root, await capture(root))
    return Object.fromEntries(
      definition.entities!.map((e) => [
        e.context!.framework,
        (e.data as { status: string }).status,
      ]),
    )
  }
  const unverified = { react: "unverified", solid: "unverified" }
  assert.deepEqual(await states(), unverified)
  const snapshot = await capture(root)
  const software = { node: process.versions.node }
  const environment = { ...software, platform: process.platform, arch: process.arch }
  const environmentDigest = digest(canonicalJson(environment))
  const row = {
    id: "demo",
    context: { framework: "react" },
    source: "sample.ts",
    export: "default",
    framework: "react",
    verify: { types: true },
    checks: [{ kind: "types", status: "passed", detail: "Checked." }],
    environment,
    environmentDigest,
  }
  const report = {
    schemaVersion: 1,
    snapshotRevision: snapshot.revision,
    inputs: snapshotSourceMap(snapshot),
    software,
    validator: {
      id: "docs-sdk/verify-examples",
      version: (
        createRequire(import.meta.url)("../packages/cli/package.json") as { version: string }
      ).version,
    },
    environmentDigest: digest(
      canonicalJson({
        platform: process.platform,
        arch: process.arch,
        software,
        environments: [environmentDigest],
      }),
    ),
    examples: [row],
  }
  const save = (value: unknown) => put("report.json", JSON.stringify(value))
  await save(report)
  assert.deepEqual(await states(), { react: "passed", solid: "unverified" })
  process.env[name] = "two"
  assert.deepEqual(await states(), { react: "stale", solid: "stale" })
  process.env[name] = "one"
  await save({ ...report, examples: [{ ...row, export: "NotTheExport" }] })
  assert.deepEqual(await states(), unverified)
  await save({ ...report, examples: [{ ...row, context: { framework: "vue" } }] })
  assert.deepEqual(await states(), unverified)
  await save({ ...report, examples: [{ ...row, checks: [] }] })
  assert.deepEqual(await states(), unverified)
  await save({
    ...report,
    examples: [{ ...row, environment: { ...environment, typescript: "changed" } }],
  })
  assert.deepEqual(await states(), unverified)
  await put("report.json", "")
  assert.deepEqual(await states(), unverified)
  const replacing = await capture(root)
  await save({
    ...report,
    snapshotRevision: replacing.revision,
    inputs: snapshotSourceMap(replacing),
  })
  assert.deepEqual(await states(), { react: "passed", solid: "unverified" })
  await put("sample.ts", "export default () => 43")
  assert.deepEqual(await states(), { react: "stale", solid: "stale" })
})

test("an authored claim and development inspector consume checks from the saved local CLI report", async (t) => {
  const { readFile, realpath } = await import("node:fs/promises")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { inspectPage } = await import("../packages/site/src/dev-inspector.ts")
  const { verifyExamples } = await import("../packages/cli/src/verify-examples.ts")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/verify-evidence-inspector-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(resolve(root, "sample.ts"), "export default () => 42")
  await writeFile(
    resolve(root, "content/pages/guide/status.mdx"),
    '# Status\n\nVerification: <Value ref="example:demo" select="status" />.',
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineExample } from "@docs-sdk-dev/core"
    import { defineClaim } from "@docs-sdk-dev/core/authoring"
    import { exampleVerificationSource } from "@docs-sdk-dev/cli/example-verification"
    const examples = [defineExample({id:"demo",markdown:"Demo",source:"sample.ts",verify:{types:true}})]
    export default {examples, sources:[exampleVerificationSource({examples,report:"report.json"})],
      contractRules:[defineClaim({id:"example-passed",ref:"example:demo",assert:{status:"passed"},severity:"warning"})]}
  `,
  )
  async function build() {
    const result = await execute(root, { operation: "docs.build", input: {} })
    assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
    const directory = await realpath(resolve(root, "dist/site"))
    const { findings } = JSON.parse(
      await readFile(resolve(directory, "contracts.json"), "utf8"),
    ) as {
      findings: { contract: string }[]
    }
    return {
      findings: findings.filter((row: { contract: string }) => row.contract === "example-passed"),
      html: await inspectPage(root, directory, "/guide/status/"),
    }
  }
  const before = await build()
  assert.equal(before.findings.length, 1)
  assert.match(before.html!, /no recorded verifier check/)
  const verified = await verifyExamples(root, ["--allow-execute"])
  assert.equal(verified.status, "pass", JSON.stringify(verified.examples))
  await writeFile(resolve(root, "report.json"), JSON.stringify(verified))
  const current = await build()
  assert.deepEqual(current.findings, [])
  assert.match(current.html!, /example:demo · types · passed · docs-sdk\/verify-examples@/)
})
