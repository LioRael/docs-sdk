import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { PassThrough } from "node:stream"

const registry = "https://registry.npmjs.org"
// The current npm release plus exact tarballs for earlier behavior baselines.
const releasePins: readonly {
  version: string
  role: "historical" | "current"
  config: string
  rendererDependencies?: readonly string[]
  integrity: Readonly<Record<string, string>>
}[] = [
  {
    version: "0.3.0",
    role: "historical",
    config: "@docs-sdk-dev/cli/config",
    integrity: {
      "@docs-sdk-dev/cli":
        "sha512-5QwTWEDy34jPCY86AfBE8cYZCbmEvwhmku6zkfduqKXZpHxhwNLt+33Hb2gJYvhAFHB3pqfpb8KsBRL1i1u/+g==",
      "@docs-sdk-dev/core":
        "sha512-EhSnX7rIZMUEkW19Y/go5xcmuylUb9CAP7qbheiWve9BWt/gA9vWzrvrRsbxSWeveQO0cBzcvzEZNcZY3qWU8Q==",
      "@docs-sdk-dev/site":
        "sha512-A+//1BNC0aX0ranAZKuHgMBC7sKUUKKX+/wTU6UE1w8+M1xi7u6lP4V0pppgIrvewD++aEIDjUN3WdNRvWCp9Q==",
    },
  },
  {
    version: "0.4.0",
    role: "historical",
    config: "@docs-sdk-dev/node/config",
    integrity: {
      "@docs-sdk-dev/cli":
        "sha512-kPrOsRoy94xf1qW30jlcFk8k/fLhrUyeWp9rgzS9ygZocek9VHWD6DVQ0vWmh6YOb79Rqt5dxg2GeMenm6sBhA==",
      "@docs-sdk-dev/core":
        "sha512-jp1NdCvKGIVemhlzXkGgV9qdbG9UuZqq574mwboXMLUipd9cfAtWpt3w2kShLtOJ9iiDyJgeWugAqW+jnqEJGg==",
      "@docs-sdk-dev/site":
        "sha512-KgtuUYrbjEJ2p55wP34iVH5tIV9MKSX63OIC4iEN1AzOP4Gt042OcS9oAw6Crrq4cR+sSB2lFStQHcMqXSTpeA==",
      "create-docs-sdk":
        "sha512-iGI0G6wKqj0a6cxEv9nqf5BGslF/FwKu/6ajufuoEWAvhF7w87Pe5sInpk89j/S7e7EO/rxDPX9XDXNHAXPJkQ==",
    },
  },
  {
    version: "0.6.0",
    role: "current",
    config: "@docs-sdk-dev/node/config",
    rendererDependencies: [
      "@solidjs/vite-plugin@3.0.1",
      "@solidjs/web@2.0.3",
      "@ui-sdk/solid@0.1.0-beta.24",
      "solid-js@2.0.3",
    ],
    integrity: {
      "@docs-sdk-dev/cli":
        "sha512-VUriu4KAxsu0tIQ7vzrkKvK5S9JI6Nin1iTLFJh98J8m/1UytL2obzoa6YXGqyPMgEBe5a7FPpFuVemdn1RUfg==",
      "@docs-sdk-dev/core":
        "sha512-Vulkab+o+oopcEJXnQIhRMDBu1I/KqwwwqhasqqtsVgZIzHXs3BUPtdQfq55vD/cKUp38u6WEPMyJfZPCh9piQ==",
      "@docs-sdk-dev/node":
        "sha512-HomzowkatjooEhR6kOv0e6HMnzx/EmdFwtQ4nzllFAap+CosTmpgUdMVxMU8RZfLB9pM12ZM+lnR1hJBhMoEGg==",
      "@docs-sdk-dev/site":
        "sha512-QvT6vq4Yn9kCz73M733uFqo4L7qvbGqzFuJjNgo4tVoLpqJUxNNqnslDeL79Ta9TDHyuCkvuLFc6w0+SlByTrA==",
      "@docs-sdk-dev/solid":
        "sha512-gFnGDMW7WLeYTp2xolkX3PJURjxRpMf5xf8n7zNS84iw1/XmCWMIeDGWv1o7y1Gm9YR9VfyZG8fvb4RYWcK9bg==",
      "create-docs-sdk":
        "sha512-1ZdSgUtuTUwzVRub/6A2e6PQOOjNqUJ4y8VgCJ46SSQSt9ph0UV/n4JO9DvfSPRmV1Tamg3QdH0JFLB/QUPczw==",
    },
  },
]
const releases = releasePins.map(({ integrity, ...release }) => ({
  ...release,
  published: Object.entries(integrity).map(([name, value]) => ({
    name,
    version: release.version,
    tarball: `${registry}/${name}/-/${name.split("/").at(-1)}-${release.version}.tgz`,
    integrity: value,
  })),
}))
const checkout = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-sdk-release-behavior-"))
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
let siteRendererOption = false
try {
  const { starterArgs } = await import("create-docs-sdk")
  siteRendererOption = starterArgs(["handbook", "--renderer", "react"]).renderer === "react"
} catch {}
console.log(JSON.stringify({
  edit: { bytes: "crlf-preserved", stale: "DOCS_REVISION_CONFLICT", published: "pinned" },
  workbenchOption: !!utilityCommands.find(({ name }) => name === "dev")?.arguments?.includes("--workbench"),
  workbenchBundleEntry: await canLoad("@docs-sdk-dev/site/workbench-bundle"),
  webMcp: webMcp ? { id: webMcp.id, version: webMcp.version, requires: webMcp.requires } : null,
  nodeInternalProject: await canLoad("@docs-sdk-dev/node/internal/project"),
  siteSsrStart: utilityCommands.some(({ name }) => name === "start"),
  siteRendererOption,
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

type ConsumerObservation = {
  edit: { bytes: string; stale: string; published: string }
  workbenchOption: boolean
  workbenchBundleEntry: boolean
  webMcp: { id: string; version: string; requires: string[] } | null
  nodeInternalProject: boolean
  siteSsrStart: boolean
  siteRendererOption: boolean
}

type CheckDiagnostic = { code: string; source: string; line: number }
type CheckReport = { status: string; findings: unknown[]; diagnostics: CheckDiagnostic[] }

function check(cli: string, directory: string) {
  const result = spawnSync(process.execPath, [cli, "check", "--json"], {
    cwd: directory,
    encoding: "utf8",
    timeout: 30_000,
  })
  if (result.error) throw result.error
  const report = JSON.parse(result.stdout || result.stderr) as CheckReport
  return { exitCode: result.status, report }
}

async function workbenchStatus(cli: string, directory: string, enabled: boolean) {
  const options = enabled ? ["--workbench"] : []
  const server = spawn(process.execPath, [cli, "dev", ...options, "--port", "0"], {
    cwd: directory,
    stdio: ["ignore", "pipe", "pipe"],
  })
  const closed = new Promise<[number | null, NodeJS.Signals | null]>((resolve) => {
    server.once("close", (status, signal) => resolve([status, signal]))
  })
  const output = new PassThrough()
  server.stdout.pipe(output, { end: false })
  server.stderr.pipe(output, { end: false })
  server.once("close", () => output.end())
  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    server.kill()
  }, 75_000)
  let transcript = ""
  try {
    for await (const line of createInterface({ input: output })) {
      transcript = (transcript + line + "\n").slice(-4096)
      const origin = line.match(/http:\/\/(?:localhost|127\.0\.0\.1):\d+/)?.[0]
      if (!origin) continue
      const result = await fetch(origin + "/__docs/workbench", {
        signal: AbortSignal.timeout(5000),
      })
      const status = result.status
      const editor = (await result.text()).includes("<title>Docs Workbench</title>")
      return { status, editor }
    }
    const [status, signal] = await closed
    throw Error(
      `Dev server did not announce its local origin (${enabled ? "Workbench" : "default"}, ${timedOut ? "timed out" : (signal ?? status)}).\n` +
        transcript,
    )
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
  ) as ConsumerObservation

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
  const diagnostics = invalid.report.diagnostics.map(({ code, source, line }) => ({
    code,
    source,
    line,
  }))
  assert.deepEqual(diagnostics, [
    { code: "DOCS_REFERENCE_UNKNOWN", source: "content/pages/guide/start.md", line: 3 },
  ])

  return {
    ...importBehavior,
    workbench,
    check: { valid: valid.report.status, invalid: diagnostics },
  }
}

const features = (result: Awaited<ReturnType<typeof observe>>) => ({
  workbenchOption: result.workbenchOption,
  workbenchBundleEntry: result.workbenchBundleEntry,
  webMcp: result.webMcp,
  nodeInternalProject: result.nodeInternalProject,
  siteSsrStart: result.siteSsrStart,
  siteRendererOption: result.siteRendererOption,
  workbench: result.workbench,
})

try {
  await fixture(source)
  await symlink(resolve("node_modules"), join(source, "node_modules"), "dir")
  const workspace = await observe(source, "@docs-sdk-dev/node/config")
  const observed = []
  for (const release of releases) {
    const installed = join(scratch, "registry-" + release.version)
    await fixture(installed)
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
        ...release.published.map(({ name, version }) => `${name}@${version}`),
        ...(release.rendererDependencies ?? []),
      ],
      { cwd: installed, stdio: ["ignore", "ignore", "inherit"], timeout: 120_000 },
    )
    const lockText = await readFile(join(installed, "package-lock.json"), "utf8")
    const lock = JSON.parse(lockText) as {
      packages: Record<string, { version: string; resolved: string; integrity: string }>
    }
    for (const { name, version, tarball, integrity } of release.published) {
      const metadata = lock.packages["node_modules/" + name]
      assert.ok(metadata, name)
      assert.equal(metadata.version, version, name)
      assert.equal(metadata.resolved, tarball, name)
      assert.equal(metadata.integrity, integrity, name)
    }
    const npm = await observe(installed, release.config).catch((cause: unknown) => {
      throw new Error(`Could not verify npm ${release.version}`, { cause })
    })
    assert.deepEqual(workspace.edit, npm.edit, release.version)
    assert.deepEqual(workspace.check, npm.check, release.version)
    observed.push({
      version: release.version,
      role: release.role,
      published: release.published,
      dependencyLockSha256: createHash("sha256").update(lockText).digest("hex"),
      ...npm,
    })
  }
  const [legacy, previous, current] = observed
  const unavailable = { status: 404, editor: false }
  assert.deepEqual(features(legacy!), {
    workbenchOption: false,
    workbenchBundleEntry: false,
    webMcp: null,
    nodeInternalProject: false,
    siteSsrStart: false,
    siteRendererOption: false,
    workbench: { default: unavailable, requested: unavailable },
  })
  // 0.4.0 shipped these capabilities, but not React Site rendering.
  assert.deepEqual(features(previous!), {
    workbenchOption: true,
    workbenchBundleEntry: true,
    webMcp: { id: "webmcp", version: "1", requires: ["markdown"] },
    nodeInternalProject: true,
    siteSsrStart: true,
    siteRendererOption: false,
    workbench: { default: unavailable, requested: { status: 200, editor: true } },
  })
  const releasedFeatures = { ...features(previous!), siteRendererOption: true }
  assert.deepEqual(features(current!), releasedFeatures)
  assert.deepEqual(features(workspace), releasedFeatures)
  const sourcePackages = await Promise.all(
    releases
      .find(({ role }) => role === "current")!
      .published.map(async ({ name }) => {
        const manifestPath = join(source, "node_modules", name, "package.json")
        const { version } = JSON.parse(await readFile(manifestPath, "utf8")) as { version: string }
        return { name, version }
      }),
  )
  console.log(
    JSON.stringify(
      {
        registry,
        node: process.versions.node,
        releases: observed,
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
