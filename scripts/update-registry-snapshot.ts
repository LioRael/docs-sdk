// After build:packages, run node --import tsx scripts/update-registry-snapshot.ts 0.8.1
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve, sep } from "node:path"
import {
  extractSdkExports,
  resolvePackageEntries,
  type PackageEntry,
} from "@docs-sdk-dev/typescript"
import ts from "typescript"

const release = process.argv[2]
assert.ok(release && /^\d+\.\d+\.\d+$/.test(release), "Supply an exact npm release.")
const snapshot = resolve("tests/fixtures/official-documentation-registry.json")
type PackageSnapshot = {
  name: string
  version: string
  integrity?: string
  entries: Record<string, Record<string, string>>
}
const prior = JSON.parse(await readFile(snapshot, "utf8")) as { packages: PackageSnapshot[] }
const registry = "https://registry.npmjs.org"
const names: string[] = []
for (const entry of await readdir("packages", { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const manifest = JSON.parse(
    await readFile(join("packages", entry.name, "package.json"), "utf8"),
  ) as { name: string; private?: boolean }
  if (!manifest.private) names.push(manifest.name)
}
names.sort()
const compiler: ts.CompilerOptions = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  skipLibCheck: true,
  types: [],
}
const digest = (source: string) => createHash("sha256").update(source).digest("hex")
const root = await mkdtemp(join(tmpdir(), "docs-sdk-registry-"))
try {
  // Keep the declaration program independent of the checkout and its workspace links.
  await writeFile(join(root, "package.json"), '{"private":true,"type":"module"}\n')
  function install(specifiers: string[]) {
    execFileSync(
      "npm",
      [
        "install",
        "--registry",
        registry,
        "--ignore-scripts",
        "--legacy-peer-deps",
        "--prefer-offline",
        "--no-audit",
        "--no-fund",
        "--save-exact",
        ...specifiers,
      ],
      { cwd: root, stdio: "inherit", timeout: 120_000 },
    )
  }
  install(names.map((name) => name + "@" + release))
  // The Solid content entry re-exports two controllers from its optional peer.
  const solid = JSON.parse(
    await readFile(join(root, "node_modules/@docs-sdk-dev/solid/package.json"), "utf8"),
  ) as { peerDependencies: Record<string, string> }
  const ui = solid.peerDependencies["@ui-sdk/solid"]
  if (ui) install(["@ui-sdk/solid@" + ui])
  const lock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8")) as {
    packages: Record<string, { version: string; resolved: string; integrity: string }>
  }
  const packages = prior.packages.filter(({ name }) => !names.includes(name))
  const entries: (PackageEntry & { owner: PackageSnapshot })[] = []
  for (const name of names) {
    const key = "node_modules/" + name
    const pinned = lock.packages[key]
    assert.equal(pinned?.version, release, name)
    assert.equal(pinned.resolved, `${registry}/${name}/-/${name.split("/").at(-1)}-${release}.tgz`)
    assert.match(pinned.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/)
    const manifest = JSON.parse(await readFile(join(root, key, "package.json"), "utf8")) as {
      name: string
      version: string
      exports: Record<string, string | { types?: string }>
    }
    assert.equal(manifest.name, name)
    assert.equal(manifest.version, release)
    const publicTypes = Object.entries(manifest.exports).filter(
      ([entry, target]) =>
        !entry.startsWith("./internal/") &&
        typeof target === "object" &&
        typeof target?.types === "string",
    )
    const resolved = resolvePackageEntries(
      { name, exports: Object.fromEntries(publicTypes) },
      join(root, "consumer.mts"),
      compiler,
      ts.sys,
      ts.ModuleKind.ESNext,
    )
    assert.deepEqual(resolved.diagnostics, [])
    assert.equal(resolved.entries.length, publicTypes.length)
    const owner: PackageSnapshot = {
      name,
      version: release,
      integrity: pinned.integrity,
      entries: {},
    }
    packages.push(owner)
    for (const entry of resolved.entries) {
      assert.ok(resolve(entry.source).startsWith(join(root, key) + sep), entry.source)
      entries.push({ ...entry, owner })
    }
  }
  const program = ts.createProgram(
    entries.map(({ source }) => source),
    compiler,
  )
  for (const { specifier, source, owner } of entries) {
    const file = program.getSourceFile(source)
    assert.ok(file?.isDeclarationFile, source)
    if (!ts.isExternalModule(file)) {
      assert.ok(file.statements.every(ts.isModuleDeclaration), specifier)
      owner.entries[specifier] = {}
      continue
    }
    const facts = extractSdkExports(program, { source, scope: specifier }, (sourceFile) => ({
      source: sourceFile.fileName,
      revision: digest(sourceFile.text),
    }))
    owner.entries[specifier] = Object.fromEntries(
      facts.map(({ data }) => [data.name, digest(data.declaration)]),
    )
  }
  packages.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const checked = new Date().toISOString().slice(0, 10)
  await writeFile(
    snapshot,
    JSON.stringify({ checked, release, registry, packages }, null, 2) + "\n",
  )
  console.log(
    `Verified ${names.length} tarballs and ${entries.length} public TypeScript entries for ${release}.`,
  )
} finally {
  await rm(root, { recursive: true, force: true })
}
