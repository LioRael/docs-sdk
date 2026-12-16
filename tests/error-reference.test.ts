import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSearchIndex, buildSemanticIndex, DocsError } from "@docs-sdk-dev/core"
import { readErrorTable } from "@docs-sdk-dev/core/authoring"
import { createSearch } from "@docs-sdk-dev/reader/search"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"
import { lookupErrors } from "../packages/cli/src/error-guide.ts"

const table = [
  "## Orders [#orders]",
  "",
  "| Code | Resolution |",
  "| --- | --- |",
  "| `ORDER_MISSING` | Restore the order. |",
  "| `ORDER_BUSY` | Retry later. |",
  "",
  "> `ORDER_BUSY` Wait for the import to finish.",
].join("\n")

test("error tables reject ambiguous entries with locations, ignoring worked examples in fences", () => {
  const text = table + "\n\n```md\n" + table + "\n```"
  assert.equal(readErrorTable(text, "orders.md")[0]?.errors.length, 2)
  for (const [bad, line] of [
    [table + "\n| `ORDER_BUSY` | Already listed. |", 9],
    [table + "\n> `NOT_LISTED` A stray example.", 9],
    [table.replace("[#orders]", ""), 5],
    [table.replace("Retry later.", ""), 6],
  ] as const) {
    assert.throws(
      () => readErrorTable(bad, "orders.md"),
      (error: unknown) =>
        error instanceof DocsError &&
        error.location.source === "orders.md" &&
        error.location.line === line,
    )
  }
})

test("a product's error extension publishes searchable anchors and located semantic facts", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/error-reference-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content"))
  await writeFile(resolve(root, "content/catalog.md"), "# Catalog\n\n" + table)
  await writeFile(
    resolve(root, "content/errors.extension.ts"),
    `
    import { errorReference } from "@docs-sdk-dev/core/authoring"
    export default errorReference({scope:"errors", catalogs:[{source:"content/catalog.md"}]})
  `,
  )
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const pages = await project(snapshot, definition).compile()
  const result = createSearch(buildSearchIndex(pages)).query("ORDER_BUSY").results
  assert.equal(result[0]?.route, "/errors/orders/#order-busy")
  const { index, diagnostics } = buildSemanticIndex(pages, {
    digest,
    relations: definition.relations,
  })
  assert.deepEqual(diagnostics, [])
  const id = "error:errors/orders#ORDER_BUSY"
  const fact = index.entities.find((item) => item.id === id)?.variants[0]
  assert.deepEqual(fact?.data, {
    code: "ORDER_BUSY",
    anchor: "order-busy",
    recovery: "Retry later.",
    example: "Wait for the import to finish.",
  })
  assert.deepEqual(
    fact?.provenance.map((item) => item.range?.start),
    [8, 10],
  )
  assert.ok(
    index.relations.some(
      (item) =>
        item.type === "derivedFrom" &&
        item.source === "section:errors/orders#order-busy" &&
        item.target === id,
    ),
  )
})

test("the offline CLI resolves pasted diagnostics once each, without loading the project or echoing unrelated input", async () => {
  const message =
    "Private project A: DOCS_VALUE_CYCLE, DOCS_LINK_BROKEN, DOCS_VALUE_CYCLE. DOCS_NOT_LISTED DOCS_SDK_REMOTE_BASE"
  const result = execFileSync(
    process.execPath,
    [
      resolve("packages/cli/dist/cli.js"),
      "error",
      message,
      "--no-project-code",
      "--root",
      "/not-a-docs-project",
      "--json",
    ],
    { encoding: "utf8" },
  )
  assert.doesNotMatch(result, /Private project A|REMOTE_BASE/)
  const report = lookupErrors(message)
  assert.deepEqual(JSON.parse(result), report)
  assert.equal(
    report.version,
    JSON.parse(await readFile("packages/cli/package.json", "utf8")).version,
  )
  assert.equal(report.status, "found")
  assert.deepEqual(report.unknown, ["DOCS_NOT_LISTED"])
  assert.deepEqual(
    report.matches.map((item) => item.code),
    ["DOCS_VALUE_CYCLE", "DOCS_LINK_BROKEN"],
  )
  assert.match(report.matches[0]!.example!, /literal value/)
  assert.equal(lookupErrors("unrelated text").status, "unknown")
  assert.deepEqual(lookupErrors("\x1b[1mDOCS_VALUE_CYCLE\x1b[0m"), lookupErrors("DOCS_VALUE_CYCLE"))
})

test("each CLI link points to the corresponding heading in both official editions", async () => {
  const pages = "apps/web/content/pages/reference/"
  const rows = async (file: string) =>
    readErrorTable(await readFile(pages + file, "utf8"), file).flatMap((group) =>
      group.errors.map((entry) => ({
        code: entry.code,
        path: "/reference/errors/" + group.id + "/#" + entry.anchor,
      })),
    )
  const entries = await rows("diagnostics.md")
  assert.deepEqual(await rows("@locale=zh-CN/diagnostics.md"), entries)
  const report = lookupErrors(entries.map((entry) => entry.code).join(" "))
  assert.deepEqual(
    report.matches.map((item) => item.url),
    entries.map((entry) => "https://docs-sdk.dev" + entry.path),
  )
})

test("every diagnostic code the packages raise has an entry in the official reference", async () => {
  const documented = new Set(
    readErrorTable(
      await readFile("apps/web/content/pages/reference/diagnostics.md", "utf8"),
      "diagnostics.md",
    ).flatMap((group) => group.errors.map((entry) => entry.code)),
  )
  const sources = execFileSync(
    "git",
    ["ls-files", "--", ":(glob)packages/*/src/**", ":(glob)packages/*/assets/**"],
    { encoding: "utf8" },
  )
    .split("\n")
    .filter((path) => /\.[cm]?tsx?$/.test(path) && !path.endsWith(".d.ts"))
  const raised = new Set<string>()
  for (const path of sources)
    for (const [, code] of (await readFile(path, "utf8")).matchAll(/["'`](DOCS_[A-Z0-9_]+)["'`]/g))
      // Environment variables share the prefix; a trailing underscore marks a code prefix.
      if (!code!.startsWith("DOCS_SDK_") && !code!.endsWith("_")) raised.add(code!)
  assert.ok(raised.size > 200)
  assert.deepEqual([...raised].filter((code) => !documented.has(code)).sort(), [])
})
