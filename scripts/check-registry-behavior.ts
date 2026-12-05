import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { once } from "node:events"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"

const registry = "https://registry.npmjs.org"
const published = [
  {
    name: "cli",
    integrity:
      "sha512-5QwTWEDy34jPCY86AfBE8cYZCbmEvwhmku6zkfduqKXZpHxhwNLt+33Hb2gJYvhAFHB3pqfpb8KsBRL1i1u/+g==",
  },
  {
    name: "core",
    integrity:
      "sha512-EhSnX7rIZMUEkW19Y/go5xcmuylUb9CAP7qbheiWve9BWt/gA9vWzrvrRsbxSWeveQO0cBzcvzEZNcZY3qWU8Q==",
  },
  {
    name: "site",
    integrity:
      "sha512-A+//1BNC0aX0ranAZKuHgMBC7sKUUKKX+/wTU6UE1w8+M1xi7u6lP4V0pppgIrvewD++aEIDjUN3WdNRvWCp9Q==",
  },
].map(({ name, integrity }) => ({
  name: "@docs-sdk-dev/" + name,
  version: "0.3.0",
  tarball: `${registry}/@docs-sdk-dev/${name}/-/${name}-0.3.0.tgz`,
  integrity,
}))
const checkout = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-sdk-release-behavior-"))
const installed = join(scratch, "registry")
const source = join(scratch, "workspace")

// Evaluate the same public calls relative to the two fixture packages.
const consumer = String.raw`
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { utilityCommands } from "@docs-sdk-dev/cli"
const config = await import(process.argv[1])

async function canLoad(specifier) {
  let entry
  try {
    entry = import.meta.resolve(specifier)
  } catch (error) {
    if (["ERR_MODULE_NOT_FOUND", "ERR_PACKAGE_PATH_NOT_EXPORTED"].includes(error.code)) return false
    throw error
  }
  await import(entry)
  return true
}

const store = createMemoryContentStore((text) => createHash("sha256").update(text).digest("hex"))
const original = await store.commit("guide", null, { format: "markdown", source: "# Start\r\n\r\nKeep v1.\r\n" })
const release = store.publish(null, { guide: original.revision })
const active = createEditSession(original, store)
const stale = createEditSession(original, store)
const start = original.value.source.indexOf("v1")
const patch = { type: "source.replace", start, end: start + 2, expected: "v1" }
active.apply([{ ...patch, text: "v2" }])
assert.deepEqual(await store.read("guide"), original)
const updated = await active.commit()
assert.equal(updated.value.source, "# Start\r\n\r\nKeep v2.\r\n")
stale.apply([{ ...patch, text: "v3" }])
await assert.rejects(stale.commit(), { code: "DOCS_REVISION_CONFLICT" })
assert.deepEqual(await store.read("guide"), updated)
assert.deepEqual(store.readPublished("guide", release.revision), original)
const webMcp = config.publish?.webMcp?.()
console.log(JSON.stringify({
  edit: { bytes: "crlf-preserved", stale: "DOCS_REVISION_CONFLICT", published: "pinned" },
  workbenchOption: !!utilityCommands.find(({ name }) => name === "dev")?.arguments?.includes("--workbench"),
  workbenchBundleEntry: await canLoad("@docs-sdk-dev/site/workbench-bundle"),
  webMcp: webMcp ? { id: webMcp.id, version: webMcp.version, requires: webMcp.requires } : null,
  nodeInternalProject: await canLoad("@docs-sdk-dev/node/internal/project"),
  siteSsrStart: utilityCommands.some(({ name }) => name === "start"),
}))
`

async function fixture(directory: string) {
  await mkdir(join(directory, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(directory, "package.json"),
    '{"name":"release-fixture","private":true,"type":"module"}\n',
  )
  await writeFile(
    join(directory, "content/pages/guide/start.md"),
    "# Start\n\nKeep this handbook handy.\n",
  )
}

function check(cli: string, directory: string) {
  const result = spawnSync(process.execPath, [cli, "check", "--json"], {
    cwd: directory,
    encoding: "utf8",
    timeout: 30_000,
  })
  if (result.error) throw result.error
  const report = JSON.parse(result.stdout || result.stderr)
  return { exitCode: result.status, report }
}

async function workbenchStatus(cli: string, directory: string, enabled: boolean) {
  const options = enabled ? ["--workbench"] : []
  const server = spawn(process.execPath, [cli, "dev", ...options, "--port", "0"], {
    cwd: directory,
    stdio: ["ignore", "pipe", "pipe"],
  })
  const closed = once(server, "close")
  const timeout = setTimeout(() => server.kill(), 45_000)
  let stderr = ""
  server.stderr.on("data", (bytes) => {
    stderr += bytes
  })
  try {
    for await (const line of createInterface({ input: server.stderr })) {
      const origin = line.match(/http:\/\/(?:localhost|127\.0\.0\.1):\d+/)?.[0]
      if (!origin) continue
      const result = await fetch(origin + "/__docs/workbench", {
        signal: AbortSignal.timeout(5000),
      })
      const status = result.status
      const editor = (await result.text()).includes("<title>Docs Workbench</title>")
      return { status, editor }
    }
    throw Error("Dev server did not announce its local origin. " + stderr)
  } finally {
    clearTimeout(timeout)
    server.kill()
    await closed
  }
}

async function observe(directory: string, config: string) {
  const cli = join(directory, "node_modules/@docs-sdk-dev/cli/dist/cli.js")
  const importBehavior = JSON.parse(
    execFileSync(process.execPath, ["--input-type=module", "-e", consumer, config], {
      cwd: directory,
      encoding: "utf8",
      timeout: 30_000,
    }),
  )

  const valid = check(cli, directory)
  assert.equal(valid.exitCode, 0)
  assert.equal(valid.report.status, "pass")
  assert.deepEqual(valid.report.findings, [])
  const workbench = {
    default: await workbenchStatus(cli, directory, false),
    requested: await workbenchStatus(cli, directory, true),
  }

  const guide = join(directory, "content/pages/guide/start.md")
  await writeFile(guide, "# Start\n\n[Missing](./missing/)\n")
  const invalid = check(cli, directory)
  assert.notEqual(invalid.exitCode, 0)
  const diagnostics = invalid.report.diagnostics.map(
    ({ code, source, line }: { code: string; source: string; line: number }) => ({
      code,
      source,
      line,
    }),
  )
  assert.deepEqual(diagnostics, [
    { code: "DOCS_REFERENCE_UNKNOWN", source: "content/pages/guide/start.md", line: 3 },
  ])

  return {
    ...importBehavior,
    workbench,
    check: { valid: valid.report.status, invalid: diagnostics },
  }
}

try {
  await Promise.all([fixture(installed), fixture(source)])
  await symlink(resolve("node_modules"), join(source, "node_modules"), "dir")
  execFileSync(
    "npm",
    [
      "install",
      "--registry",
      registry,
      "--ignore-scripts",
      "--prefer-offline",
      "--no-audit",
      "--no-fund",
      ...published.map(({ name, version }) => `${name}@${version}`),
    ],
    { cwd: installed, stdio: ["ignore", "ignore", "inherit"], timeout: 120_000 },
  )
  const lockText = await readFile(join(installed, "package-lock.json"), "utf8")
  const lock = JSON.parse(lockText)
  for (const { name, version, tarball, integrity } of published) {
    const metadata = lock.packages["node_modules/" + name]
    assert.equal(metadata.version, version, name)
    assert.equal(metadata.resolved, tarball, name)
    assert.equal(metadata.integrity, integrity, name)
  }
  const sourcePackages = await Promise.all(
    published.map(async ({ name }) => {
      const manifestPath = join(source, "node_modules", name, "package.json")
      const { version } = JSON.parse(await readFile(manifestPath, "utf8"))
      return { name, version }
    }),
  )
  const npm = await observe(installed, "@docs-sdk-dev/cli/config")
  const workspace = await observe(source, "@docs-sdk-dev/node/config")
  assert.deepEqual(workspace.edit, npm.edit)
  assert.deepEqual(workspace.check, npm.check)
  assert.deepEqual(
    [
      npm.workbenchOption,
      npm.workbenchBundleEntry,
      npm.webMcp,
      npm.nodeInternalProject,
      npm.siteSsrStart,
      npm.workbench,
    ],
    [
      false,
      false,
      null,
      false,
      false,
      {
        default: { status: 404, editor: false },
        requested: { status: 404, editor: false },
      },
    ],
  )
  assert.deepEqual(
    [
      workspace.workbenchOption,
      workspace.workbenchBundleEntry,
      workspace.webMcp,
      workspace.nodeInternalProject,
      workspace.siteSsrStart,
      workspace.workbench,
    ],
    [
      true,
      true,
      { id: "webmcp", version: "1", requires: ["markdown"] },
      true,
      true,
      { default: { status: 404, editor: false }, requested: { status: 200, editor: true } },
    ],
  )
  console.log(
    JSON.stringify(
      {
        registry,
        published,
        dependencyLockSha256: createHash("sha256").update(lockText).digest("hex"),
        node: process.versions.node,
        npm,
        source: {
          revision: execFileSync("git", ["rev-parse", "HEAD"], {
            cwd: checkout,
            encoding: "utf8",
          }).trim(),
          packages: sourcePackages,
          ...workspace,
        },
      },
      null,
      2,
    ),
  )
} finally {
  await rm(scratch, { recursive: true, force: true })
}
