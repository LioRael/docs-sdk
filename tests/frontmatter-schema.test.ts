import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { DocsError, validateFrontmatter, type StandardSchemaV1 } from "@docs-sdk-dev/core"

/** A small Standard Schema, as Zod or Valibot would provide: `author` is required text, `tags` defaults to []. */
const schema: StandardSchemaV1<unknown, Record<string, unknown>> = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate(value) {
      const fields = value as Record<string, unknown>
      const issues: StandardSchemaV1.Issue[] = []
      if (typeof fields.author !== "string")
        issues.push({ message: "Required text", path: ["author"] })
      if (fields.tags !== undefined && !Array.isArray(fields.tags))
        issues.push({ message: "Expected a list", path: [{ key: "tags" }] })
      return issues.length
        ? { issues }
        : { value: { ...fields, tags: fields.tags ?? [], provenance: "schema-internal" } }
    },
  },
}
const page = { scope: "blog", id: "launch", dimensions: {}, file: "content/pages/blog/launch.md" }

test("a frontmatter schema supplies meta with its defaults and leaves the fields Docs SDK reads alone", async () => {
  const meta = await validateFrontmatter(
    schema,
    page,
    "---\ntitle: Launch\norder: 2\nauthor: Ada\n---\n# Launch\n",
  )
  assert.deepEqual(meta, { author: "Ada", tags: [] })
  assert.equal(
    await validateFrontmatter(() => undefined, page, "# Launch\n"),
    undefined,
    "a function can skip a page",
  )
})

test("schema issues name the field and its line, and an async schema works", async () => {
  await assert.rejects(
    validateFrontmatter(schema, page, "---\ntitle: Launch\ntags: nope\n---\n"),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_PAGE_INVALID" &&
      error.location.field === "author" &&
      error.location.line === 1 &&
      error.message ===
        "Frontmatter does not match the project's schema: author: Required text; tags: Expected a list.",
  )
  const later: StandardSchemaV1<unknown, Record<string, unknown>> = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate: async () => ({ issues: [{ message: "Too long", path: ["summary"] }] }),
    },
  }
  await assert.rejects(
    validateFrontmatter(later, page, "---\ntitle: Launch\nsummary: x\n---\n"),
    (error: unknown) => error instanceof DocsError && error.location.line === 3,
  )
  await assert.rejects(
    validateFrontmatter({} as never, page, "# A\n"),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECT_INVALID",
  )
})

test("the project schema applies per section when docs validate runs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-frontmatter-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await mkdir(join(root, "content/pages/blog"), { recursive: true })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n\nNo author needed.\n")
  await writeFile(
    join(root, "content/pages/blog/launch.md"),
    "---\ndescription: We shipped.\n---\n# Launch\n\nHello.\n",
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
    const author = { "~standard": { version: 1, vendor: "test", validate: (value) => typeof value.author === "string"
      ? { value } : { issues: [{ message: "Required", path: ["author"] }] } } }
    export default { frontmatter: page => page.scope === "blog" ? author : undefined }
  `,
  )
  const validate = () =>
    spawnSync(
      process.execPath,
      [resolve("packages/cli/dist/cli.js"), "validate", "--root", root, "--json"],
      { encoding: "utf8" },
    )
  const failed = validate()
  assert.equal(failed.status, 1)
  const [diagnostic] = (
    JSON.parse(failed.stderr) as {
      diagnostics: { code: string; source: string; message: string }[]
    }
  ).diagnostics
  assert.equal(diagnostic.code, "DOCS_PAGE_INVALID")
  assert.equal(diagnostic.source, "content/pages/blog/launch.md")
  assert.match(diagnostic.message, /author: Required/)
  await writeFile(
    join(root, "content/pages/blog/launch.md"),
    "---\ndescription: We shipped.\nauthor: Ada\n---\n# Launch\n\nHello.\n",
  )
  const passed = validate()
  assert.equal(passed.status, 0, passed.stderr)
  assert.equal(JSON.parse(passed.stdout).valid, true)
})
