import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { resolveModuleImports } from "@docs-sdk-dev/linker"
import { captureDocumentationLock, verifyDocumentationLock } from "@docs-sdk-dev/linker/lock"
import { discoverDocumentation, type ModuleImport } from "@docs-sdk-dev/reader/node"

test("published imports bind nested software versions, explain cycles and record verifiable transitive locks", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-module-imports-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const app = join(root, "app")
  const consumer = join(app, "node_modules/consumer")
  const plugin = join(consumer, "node_modules/plugin")
  const nested = join(plugin, "node_modules/lib")
  const lib = join(app, "node_modules/lib")
  async function install(
    directory: string,
    name: string,
    version: string,
    imports?: Record<string, ModuleImport>,
  ) {
    const source = await mkdtemp(join(root, "source-"))
    const software = { name, version, type: "module", main: "./runtime.mjs" }
    await mkdir(join(source, "content/pages/guide"), { recursive: true })
    await writeFile(join(source, "package.json"), JSON.stringify(software))
    await writeFile(join(source, "content/pages/guide/setup.md"), `# Setup\n\n${name} ${version}\n`)
    const release = await publishDocumentation({
      root: source,
      output: join(directory, "docs"),
      exports: { setup: { scope: "guide", id: "setup" } },
      imports,
    })
    await writeFile(
      join(directory, "package.json"),
      JSON.stringify({
        ...software,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: release.inventoryRevision,
        },
      }),
    )
    await writeFile(
      join(directory, "runtime.mjs"),
      'throw new Error("Reading an import must never execute the installed package.")',
    )
    return release.inventoryRevision
  }
  const ref = (pkg: string, version: string, key = "setup") => ({
    package: pkg,
    version,
    export: key,
  })
  await install(consumer, "consumer", "1.0.0", {
    plugin: ref("plugin", "^1"),
    current: ref("lib", "^2"),
  })
  await install(plugin, "plugin", "1.0.0", { runtime: ref("lib", "^1") })
  const oldPin = await install(nested, "lib", "1.3.0")
  const newPin = await install(lib, "lib", "2.4.0")
  const options = { projectRoot: app }
  const opened = await discoverDocumentation(app, "consumer", options)
  assert.equal(opened.status, "opened")
  const linked = await resolveModuleImports(opened, options)
  assert.equal(linked.status, "exact")
  assert.deepEqual(
    linked.receipt.modules.map((m) => [m.name, m.version]),
    [
      ["consumer", "1.0.0"],
      ["lib", "2.4.0"],
      ["plugin", "1.0.0"],
      ["lib", "1.3.0"],
    ],
  )
  assert.deepEqual(
    linked.receipt.bindings.map((row) => [row.from, row.alias, row.to]),
    [
      [0, "current", 1],
      [0, "plugin", 2],
      [2, "runtime", 3],
    ],
  )
  assert.deepEqual(
    linked.receipt.bindings
      .filter((row) => row.reference.project === "lib")
      .map((row) => row.reference.inventoryRevision),
    [newPin, oldPin],
  )
  assert.ok(linked.receipt.bindings.every((row) => row.reference.entity === "document:guide/setup"))
  const command = parseCommand("context", ["--package", "consumer", "--export", "setup"])!
  const response = (await execute(app, command, ["read"], false)).result as {
    imports: typeof linked
  }
  assert.deepEqual(response.imports, linked)
  const selection = { packages: ["consumer"] }
  const lock = await captureDocumentationLock(app, selection, options)
  assert.equal(lock.status, "locked")
  await install(nested, "lib", "1.3.1")
  assert.equal((await verifyDocumentationLock(app, lock.lock, selection, options)).status, "stale")
  await install(plugin, "plugin", "1.0.0", {
    badExport: ref("lib", "^1", "unknown"),
    missing: ref("absent", "*"),
    incompatible: ref("lib", "^3"),
    self: ref("consumer", "^1"),
    invalid: ref("lib", "invalid range"),
  })
  const invalid = await resolveModuleImports(opened, options)
  assert.equal(invalid.status, "unresolved")
  assert.deepEqual(
    invalid.gaps.map((row) => row.reason),
    ["not-found", "version-conflict", "invalid-version-range", "package-missing", "cycle"],
  )
  assert.deepEqual(invalid.gaps.at(-1)?.cycle, [0, 2, 0])
  const failed = (await execute(app, command, ["read"], false)).result as { status: string }
  assert.equal(failed.status, "unresolved-imports")
  assert.equal((await captureDocumentationLock(app, selection, options)).status, "unresolved")
})
