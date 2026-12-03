import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { documentationGapReport } from "../packages/cli/src/documentation-gaps.ts"

test("local gap reports omit private queries, endpoint URLs, source paths and page bodies", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-gaps-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const output = execFileSync(
    process.execPath,
    [
      resolve("packages/cli/dist/cli.js"),
      "context",
      "--package",
      "absent-lib",
      "--export",
      "errors/timeout",
      "--gap-report",
      "--no-project-code",
      "--root",
      root,
    ],
    { encoding: "utf8" },
  )
  assert.deepEqual(JSON.parse(output), {
    schemaVersion: 1,
    gaps: [{ reason: "package-missing", package: "absent-lib", export: "errors/timeout" }],
  })
  const report = documentationGapReport(
    { query: "private project" },
    {
      status: "found",
      results: [{ markdown: "private" }],
      gaps: [
        {
          document: "document:guides/start",
          status: "unsupported-context",
          editions: [{ customer: "private" }],
        },
      ],
      totalGaps: 4,
    },
  )
  assert.deepEqual(report, {
    schemaVersion: 1,
    gaps: [{ reason: "unsupported-context", document: "document:guides/start" }],
    total: 4,
  })
  assert.deepEqual(
    documentationGapReport(
      {},
      {
        status: "unresolved-imports",
        imports: {
          gaps: [
            {
              from: 1,
              alias: "local-alias",
              package: "router",
              export: "middleware",
              reason: "version-conflict",
              wanted: "^2",
              actual: "1.0.0",
            },
          ],
        },
      },
    ).gaps,
    [
      {
        reason: "version-conflict",
        package: "router",
        export: "middleware",
        wanted: "^2",
        actual: "1.0.0",
      },
    ],
  )
  assert.deepEqual(documentationGapReport({}, { status: "exact", value: "private" }).gaps, [])
})
