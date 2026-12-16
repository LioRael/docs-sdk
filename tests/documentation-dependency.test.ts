import assert from "node:assert/strict"
import { createServer } from "node:http"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { once } from "node:events"
import type { AddressInfo } from "node:net"
import test from "node:test"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import {
  compareDocumentExports,
  createDocumentationResolver,
  openPackageDocs,
  discoverDocumentation,
  findInstalledPackage,
} from "@docs-sdk-dev/reader/node"

test("two physical installs import one public name from a sidecar and an explicitly allowed HTTP publication", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-module-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const name = "@fixture/ui"
  const sidecar = join(root, "packages", "ui-docs")
  const data = join(sidecar, "docs")
  const softwareRoot = join(root, "source")
  const first = join(root, "apps", "v1")
  const second = join(root, "apps", "v2")
  const json = (path: string, value: unknown) => writeFile(path, JSON.stringify(value))
  await mkdir(join(softwareRoot, "content/pages/guide"), { recursive: true })
  await mkdir(join(first, "node_modules/@fixture/ui"), { recursive: true })
  await mkdir(join(second, "node_modules/@fixture/ui"), { recursive: true })
  await mkdir(sidecar, { recursive: true })
  await json(join(sidecar, "package.json"), { name: "@fixture/ui-docs", version: "3.0.0" })
  await symlink(sidecar, join(first, "node_modules/@fixture/ui-docs"), "dir")
  const releases = []
  for (const [version, page] of [
    ["1.0.0", "old-name"],
    ["2.0.0", "new-name"],
  ]) {
    await json(join(softwareRoot, "package.json"), { name, version })
    await writeFile(
      join(softwareRoot, "content/pages/guide", page + ".md"),
      `# Usage\n\nUse version ${version}.\n`,
    )
    const options = {
      root: softwareRoot,
      output: data,
      exports: { usage: { scope: "guide", id: page }, fact: { entity: "document:guide/" + page } },
    }
    const release = await publishDocumentation(options)
    assert.deepEqual(await publishDocumentation(options), release)
    releases.push(release)
  }

  const requests: string[] = []
  const server = createServer(async (req, res) => {
    requests.push(req.url!)
    const bytes = await readFile(join(data, req.url!)).catch(() => undefined)
    res.writeHead(bytes ? 200 : 404).end(bytes)
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
  const [v1, v2] = releases
  const locator = {
    schemaVersion: 1,
    distribution: "sidecar",
    package: "@fixture/ui-docs",
    inventoryRevision: v1!.inventoryRevision,
  }
  const remote = {
    schemaVersion: 1,
    distribution: "remote",
    base,
    inventoryRevision: v2!.inventoryRevision,
  }
  const softwareFile = (from: string) => join(from, "node_modules/@fixture/ui/package.json")
  await json(softwareFile(first), {
    ...v1!.software,
    exports: { ".": "./throw.js" },
    docsSdk: locator,
  })
  await json(softwareFile(second), { ...v2!.software, docsSdk: remote })
  assert.equal((await findInstalledPackage(first, name))?.manifest.version, "1.0.0")
  assert.equal((await discoverDocumentation(second, name)).status, "remote-denied")
  assert.equal(requests.length, 0)
  for (const [from, version] of [
    [first, "1.0.0"],
    [second, "2.0.0"],
  ]) {
    const opened = await openPackageDocs(name, {
      from: pathToFileURL(join(from!, "consumer.mjs")).href,
      remoteBases: [base],
    })
    assert.equal(opened.status, "opened")
    const doc = opened.docs
    const result = await doc.readExport("usage")
    assert.equal(result.status, "exact")
    assert.equal(result.kind, "markdown")
    assert.ok(result.value.markdown.includes("Use version " + version))
    assert.equal((await doc.readExport("constructor")).status, "not-found")
    const fact = await doc.readExport("fact")
    assert.equal(fact.status, "exact")
    assert.equal(fact.kind, "entity")
    assert.ok(fact.value.provenance.some((source) => source.source.endsWith(".md")))
  }
  assert.deepEqual(
    requests.slice(0, 4).map((path) => path.split("/").slice(2).join("/")),
    ["artifacts.json", "manifest.json", "module.json", "content/guide/new-name/index.md"],
  )
  assert.equal(requests.length, 5)
  await json(softwareFile(second), {
    ...v2!.software,
    docsSdk: { ...remote, inventoryRevision: "0".repeat(64) },
  })
  assert.equal(
    (await discoverDocumentation(second, name, { remoteBases: [base] })).status,
    "publication-missing",
  )
  const resolver = createDocumentationResolver(first, { projectRoot: root })
  assert.equal((await resolver.find(name))?.manifest.version, "1.0.0")
  await json(softwareFile(first), { ...v2!.software, docsSdk: locator })
  const captured = await resolver.open(name)
  assert.equal(captured.status, "opened")
  assert.equal(captured.software.version, "1.0.0")
  assert.equal((await discoverDocumentation(first, name)).status, "version-conflict")
  await json(softwareFile(first), { ...v1!.software, docsSdk: locator })
  const old = await discoverDocumentation(first, name)
  assert.equal(old.status, "opened")
  await writeFile(
    join(v1!.directory, "content/guide/old-name/index.md"),
    "changed after publication",
  )
  if (old.status === "opened")
    await assert.rejects(old.readExport("usage"), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("public export comparison allows an internal move and diagnoses removal or narrowing", () => {
  const software = { name: "widgets", version: "1.0.0" }
  const old = { scope: "guide", id: "old" }
  const next = { scope: "guide", id: "new" }
  assert.deepEqual(
    compareDocumentExports(
      { schemaVersion: 1, software, exports: { gone: old, moved: old, whole: old } },
      { schemaVersion: 1, software, exports: { moved: next, whole: { ...next, section: "body" } } },
    ),
    [
      { name: "gone", reason: "removed" },
      { name: "whole", reason: "narrowed-to-section" },
    ],
  )
})

test("embedded documentation survives an offline npm pack/install with zero software runtime dependencies", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-embedded-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, "source"),
    consumer = join(root, "consumer")
  await mkdir(join(source, "content/pages/guide"), { recursive: true })
  await mkdir(consumer)
  const software = {
    name: "fixture-embedded",
    version: "1.2.3",
    files: ["docs", "runtime.mjs"],
    exports: { ".": "./runtime.mjs" },
  }
  await writeFile(join(source, "package.json"), JSON.stringify(software))
  await writeFile(
    join(source, "runtime.mjs"),
    'throw new Error("Documentation must not execute the library.")',
  )
  await writeFile(join(source, "content/pages/guide/setup.md"), "# Setup\n\nOffline content.")
  const release = await publishDocumentation({
    root: source,
    output: join(root, "artifact"),
    exports: {
      setup: { scope: "guide", id: "setup", section: "body" },
    },
  })
  const { cp } = await import("node:fs/promises")
  await cp(join(root, "artifact"), join(source, "docs"), { recursive: true })
  await writeFile(
    join(source, "package.json"),
    JSON.stringify({
      ...software,
      docsSdk: {
        schemaVersion: 1,
        distribution: "embedded",
        inventoryRevision: release.inventoryRevision,
      },
    }),
  )
  const { execFileSync } = await import("node:child_process")
  execFileSync(
    "npm",
    ["pack", "--offline", "--silent", "--ignore-scripts", "--pack-destination", root],
    { cwd: source },
  )
  await writeFile(join(consumer, "package.json"), '{"private":true}')
  execFileSync(
    "npm",
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      join(root, "fixture-embedded-1.2.3.tgz"),
    ],
    { cwd: consumer },
  )
  const lock = JSON.parse(await readFile(join(consumer, "package-lock.json"), "utf8")) as {
    packages: Record<string, unknown>
  }
  assert.deepEqual(Object.keys(lock.packages), ["", "node_modules/fixture-embedded"])
  const opened = await discoverDocumentation(consumer, software.name)
  assert.equal(opened.status, "opened")
  const exported = await opened.readExport("setup")
  assert.equal(exported.status, "exact")
  assert.equal(exported.kind, "markdown")
  assert.match(exported.value.markdown, /Offline content/)
})

test("section exports omit sibling text, enclosing metadata and unrelated facts, and obey producer contracts", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-public-section-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, "package.json"),
    '{"name":"widgets","version":"1.0.0","type":"module"}',
  )
  const config = `import { inlineSource } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core/sources"))};
import { defineSource } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core/sources"))}
import { markdown } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core"))}
    export default {
      sources: [defineSource({sourceId: "rows", implementationRevision:"1", load() { return {facts: [
        {id:"record:public",type:"record",data:{value:"allowed"},provenance:[]},
        {id:"field:unlisted",type:"field",data:{name:"private-fact-marker",description:""},provenance:[]}
      ]} }})],
      collections: [{ id:"parts",scope:"guide",template:{id:"guide", source:"docs.config.ts", sections:[
        {id:"visible", build:()=>markdown("Public text.")},
        {id:"hidden", build:()=>markdown("private-text-marker")}
      ]},from: inlineSource(() => [{ id:"intro",title:"private-title-marker",description:"private-description-marker",data:{} }])}]
    }`
  await writeFile(join(root, "docs.config.ts"), config)
  const options = {
    root,
    output: join(root, "dist/published"),
    exports: {
      visible: { scope: "guide", id: "intro", section: "visible" },
      fact: { entity: "record:public" },
    },
  }
  const release = await publishDocumentation(options)
  const inventory = JSON.parse(
    await readFile(join(release.directory, "artifacts.json"), "utf8"),
  ) as { files: Record<string, unknown> }
  const contents = await Promise.all(
    Object.keys(inventory.files).map((path) => readFile(join(release.directory, path), "utf8")),
  )
  const serialized = contents.join("\n")
  assert.match(serialized, /Public text/)
  assert.doesNotMatch(
    serialized,
    /private-(?:text|title|description|fact)-marker|field:unlisted|sections\/hidden/,
  )
  await writeFile(
    join(root, "docs.config.ts"),
    config.replace(
      "sources: [",
      'contracts: {"field-has-description": {severity:"error"}}, sources: [',
    ),
  )
  await assert.rejects(publishDocumentation(options), { code: "DOCS_CONTRACT_FAILED" })
})

test("project boundaries contain nested package lookups, symlinked sidecars and declarations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-reader-boundary-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const app = join(root, "apps/a")
  await mkdir(join(app, "node_modules"), { recursive: true })
  await mkdir(join(root, "node_modules/widgets"), { recursive: true })
  const pin = "a".repeat(64)
  const sidecarPackage = {
    name: "widgets",
    version: "1.0.0",
    docsSdk: {
      schemaVersion: 1,
      inventoryRevision: pin,
      distribution: "sidecar",
      package: "widgets-help",
    },
  }
  await writeFile(join(root, "node_modules/widgets/package.json"), JSON.stringify(sidecarPackage))
  assert.equal(await findInstalledPackage(app, "widgets", { projectRoot: app }), undefined)
  await symlink(join(root, "node_modules/widgets"), join(app, "node_modules/widgets"), "dir")
  await assert.rejects(discoverDocumentation(app, "widgets", { projectRoot: app }), /escapes/)
  await rm(join(app, "node_modules/widgets"))
  await mkdir(join(app, "node_modules/widgets"))
  await writeFile(join(app, "node_modules/widgets/package.json"), JSON.stringify(sidecarPackage))
  await mkdir(join(root, "sidecar"))
  await writeFile(join(root, "sidecar/package.json"), '{"name":"widgets-help","version":"1.0.0"}')
  await symlink(join(root, "sidecar"), join(app, "node_modules/widgets-help"), "dir")
  await assert.rejects(discoverDocumentation(app, "widgets", { projectRoot: app }), /escapes/)
  await assert.rejects(findInstalledPackage(root, "widgets", { projectRoot: app }), /escapes/)
})

test("an enclosing workspace name and a missing nearest manifest never select an unrelated installation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-reader-scope-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const app = join(root, "workspace/app")
  await mkdir(join(app, "src"), { recursive: true })
  await writeFile(join(app, "package.json"), '{"name":"consumer","version":"1.0.0"}')
  await writeFile(join(root, "package.json"), '{"name":"widgets","version":"9.9.9"}')
  assert.equal(
    await findInstalledPackage(join(app, "src"), "widgets", { projectRoot: root }),
    undefined,
  )
  await mkdir(join(root, "node_modules/widgets"), { recursive: true })
  await writeFile(
    join(root, "node_modules/widgets/package.json"),
    '{"name":"widgets","version":"2.0.0"}',
  )
  await mkdir(join(app, "node_modules/widgets"), { recursive: true })
  await assert.rejects(
    findInstalledPackage(app, "widgets", { projectRoot: root }),
    /metadata missing/,
  )
})

test("portable inventories reject nonlocal artifact names before a generic host reads publication data", async () => {
  const { openPinnedReader } = await import("@docs-sdk-dev/reader")
  const { createHash } = await import("node:crypto")
  const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
  for (const path of ["../elsewhere", "https://other.invalid/data", "/absolute", "%2e%2e/data"]) {
    const inventory = Buffer.from(
      JSON.stringify({
        schemaVersion: 1,
        buildRevision: "fixture",
        files: {
          [path]: { bytes: 0, sha256: sha256(new Uint8Array()) },
        },
      }),
    )
    const reads: string[] = []
    await assert.rejects(
      openPinnedReader(sha256(inventory), {
        sha256,
        async readBytes(name) {
          reads.push(name)
          return inventory
        },
      }),
      { code: "DOCS_ARTIFACT_INTEGRITY" },
    )
    assert.deepEqual(reads, ["artifacts.json"])
  }
})
