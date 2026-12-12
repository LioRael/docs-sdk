import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { formatDiagnostics, formatResult, plain } from "../packages/cli/src/human.ts"
import { decodeInvocation, decodeOperationSwitches } from "../packages/cli/src/commands.ts"

test("context help shows retrieval and validation forms separately", () => {
  const usage = execFileSync(process.execPath, ["packages/cli/dist/cli.js", "context", "--help"], {
    encoding: "utf8",
  })
  assert.match(usage, /docs context <query>.*--document.*--package.*--gap-report/)
  assert.match(usage, /docs context --validate <request-json>\n/)
  assert.match(usage, /docs context --available-values/)
  assert.match(usage, /docs context --changed/)
})

test("the invocation decoder consistently handles project, help and output options", () => {
  assert.equal(decodeInvocation([], true).format, "text")
  assert.equal(decodeInvocation([], false).format, "json")
  assert.equal(decodeInvocation(["--json"], true).format, "json")
  assert.equal(decodeInvocation(["--format", "text"], false).format, "text")
  assert.equal(decodeInvocation(["impact", "--format=markdown"], false).explicit, "markdown")
  assert.deepEqual(decodeInvocation(["--root=project", "search", "--format=json", "-h"], true), {
    command: "search",
    args: [],
    root: "project",
    help: true,
    explicit: "json",
    format: "json",
  })
  assert.deepEqual(decodeInvocation(["search", "--", "--json", "--root"], true).args, [
    "--",
    "--json",
    "--root",
  ])
  assert.throws(() => decodeInvocation(["build", "--root", "--json"], false), /value.*--root/)
  assert.throws(
    () => decodeInvocation(["build", "--root=one", "--root", "two"], false),
    /Unexpected option --root/,
  )
  assert.throws(
    () => decodeInvocation(["build", "--json", "--format", "text"], false),
    /one output option/,
  )
  assert.throws(
    () => decodeInvocation(["build", "--format=markdown"], false),
    /output format markdown/,
  )
  assert.deepEqual(
    decodeOperationSwitches("context", ["query", "--gap-report", "--no-project-code"]),
    {
      args: ["query"],
      allowProjectCode: false,
      gapReport: true,
    },
  )
  assert.throws(
    () => decodeOperationSwitches("context", ["--no-project-code", "--no-project-code"]),
    /Unexpected option/,
  )
})

test("build phase timings appear only on request", () => {
  const receipt = { directory: "dist/site", documents: 1 }
  assert.equal(formatResult("build", receipt, ".", plain), "✓ Built 1 document into dist/site.\n")
  assert.match(
    formatResult("build", { ...receipt, phasesMs: { capture: 0.4, compile: 5 } }, ".", plain)!,
    /capture 0\.4 ms, compile 5 ms/,
  )
})

test("check findings read as severity, contract, location, message and entity, errors first and waived last", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-human-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "button.tsx"), "export interface Props {\n  label: string\n}\n")
  const text = formatResult(
    "check",
    {
      status: "fail",
      checked: 3,
      summary: { errors: 1, warnings: 1, waived: 1 },
      findings: [
        {
          contract: "component-has-example",
          severity: "warning",
          entity: "component:ui/button",
          message: "No example.",
          evidence: [],
        },
        {
          contract: "prop-has-description",
          severity: "error",
          entity: "prop:ui/button#label",
          message: "The prop has no description.",
          evidence: [{ source: "button.tsx", range: { start: 2, end: 2 } }],
        },
        {
          contract: "component-has-example",
          severity: "warning",
          entity: "component:ui/internal",
          message: "No example.",
          waived: "Not public.",
          evidence: [],
        },
      ],
    },
    root,
    plain,
  )
  assert.equal(
    text,
    [
      "error prop-has-description  button.tsx:2\n  The prop has no description.\n  2 |   label: string\n  prop:ui/button#label",
      "warning component-has-example\n  No example.\n  component:ui/button",
      "waived component-has-example\n  No example.\n  component:ui/internal\n  Waived: Not public.",
      "✗ Checked 3 facts: 1 error, 1 warning, 1 waived.",
    ].join("\n\n") + "\n",
  )
  assert.equal(
    formatResult("search", { results: [] }, root, plain),
    undefined,
    "commands without a text form print JSON",
  )
  assert.equal(
    formatDiagnostics(
      [{ code: "DOCS_X", severity: "error", message: "Broken.", source: "missing.md", line: 4 }],
      root,
      plain,
    ),
    "error DOCS_X  missing.md:4\n  Broken.\n",
    "an unreadable file still names its location",
  )
})

test("the CLI prints readable errors on request and keeps JSON in a pipe", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-human-cli-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/a.md"), "# A\n\nSee [missing](/guide/nope/).\n")
  const cli = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [resolve("packages/cli/dist/cli.js"), "validate", "--root", root, ...args],
      { encoding: "utf8" },
    )
  const text = cli("--format", "text")
  assert.equal(text.status, 1)
  assert.equal(
    text.stderr,
    "error DOCS_REFERENCE_UNKNOWN  content/pages/guide/a.md:3\n  Unresolved documentation link /guide/nope/.\n  3 | See [missing](/guide/nope/).\n  https://docs-sdk.dev/reference/errors/publication-reader/#docs-reference-unknown\n",
  )
  const piped = cli()
  assert.equal(piped.status, 1)
  assert.equal(JSON.parse(piped.stderr).diagnostics[0].code, "DOCS_REFERENCE_UNKNOWN")
  assert.match(
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "--help"], {
      encoding: "utf8",
    }),
    /^Usage: docs <command>/,
  )
})

test("command help prints supported usage without loading a project", () => {
  const result = spawnSync(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "build", "--root", "/path/does-not-exist", "--help"],
    { encoding: "utf8" },
  )
  assert.equal(result.status, 0)
  assert.match(result.stdout, /docs build \[--ssr\]/)
  assert.match(result.stdout, /docs build --isolated/)
  assert.equal(result.stderr, "")
})
