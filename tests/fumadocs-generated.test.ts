import test from "node:test"
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"

const run = promisify(execFile)
const example = resolve("examples/fumadocs")

type GeneratedPage = {
  url: string
  title: string
  html: string
  markdown: string
  losses: { source: string }[]
  release: { content: { blocks: unknown[] }; sources: { provenance: unknown }[] }
}

test("a generated Fumadocs collection renders the host component and projects the same MDX into portable help", async (t) => {
  const cwd = await mkdtemp(join(example, ".collection-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const dir = join(cwd, "content/support")
  await mkdir(dir, { recursive: true })
  const original = await readFile(join(example, "content/support/licensing.mdx"), "utf8")
  await writeFile(join(dir, "licensing.mdx"), original)
  async function generate() {
    const { stdout } = await run(
      process.execPath,
      [
        "--import",
        "tsx",
        "--import",
        join(example, "src/register-mdx.mjs"),
        join(example, "src/generated.mjs"),
      ],
      { cwd },
    )
    return JSON.parse(stdout) as GeneratedPage[]
  }
  const [page] = await generate()
  assert.equal(page.url, "/support/licensing")
  assert.equal(page.title, "License renewal")
  assert.match(
    page.html,
    /<details><summary>Renewal window<\/summary><p>Keep your <strong>receipt<\/strong>/,
  )
  assert.match(page.markdown, /> \*\*Renewal window\*\*[\s\S]*Contact the support team/)
  assert.deepEqual(page.losses, [
    {
      target: "markdown",
      kind: "mdx-component",
      severity: "info",
      source: "licensing.mdx",
      line: 7,
      message: "<SupportNote> uses its static content projection.",
    },
  ])
  assert.equal(await readFile(join(dir, "licensing.mdx"), "utf8"), original)
  const moved = join(dir, "renewals.mdx")
  await rename(join(dir, "licensing.mdx"), moved)
  await writeFile(moved, original.replace("receipt", "invoice"))
  const next = await generate()
  assert.deepEqual(
    next.map((entry: { url: string }) => entry.url),
    ["/support/renewals"],
  )
  assert.match(next[0].html, /<strong>invoice<\/strong>/)
  assert.match(next[0].markdown, /\*\*invoice\*\*/)
  assert.match(JSON.stringify(page.release.content.blocks), /receipt/)
  assert.equal(next[0].losses[0].source, "renewals.mdx")
})

test("a source edit after Fumadocs compiles leaves both representations on the compiled version", async (t) => {
  const cwd = await mkdtemp(join(example, ".collection-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const dir = join(cwd, "content/support")
  await mkdir(dir, { recursive: true })
  const source = join(dir, "licensing.mdx")
  const original = await readFile(join(example, "content/support/licensing.mdx"), "utf8")
  const edited = original.replace("receipt", "invoice")
  await writeFile(source, original)

  const hook = join(cwd, "edit-after-compile.mjs")
  await writeFile(
    hook,
    `import {writeFile} from "node:fs/promises"
    import {fileURLToPath, pathToFileURL} from "node:url"
    import {realpathSync} from "node:fs"
    const source = pathToFileURL(realpathSync(${JSON.stringify(source)})).pathname
    export async function load(url, context, nextLoad) {
      const result = await nextLoad(url, context)
      if (new URL(url).pathname === source) await writeFile(fileURLToPath(url), ${JSON.stringify(edited)})
      return result
    }`,
  )
  const preload =
    "data:text/javascript," +
    encodeURIComponent(
      `import {register} from "node:module"; register(${JSON.stringify(pathToFileURL(hook).href)})`,
    )
  const { stdout } = await run(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      join(example, "src/register-mdx.mjs"),
      "--import",
      preload,
      join(example, "src/generated.mjs"),
    ],
    { cwd },
  )
  const [page] = JSON.parse(stdout) as GeneratedPage[]
  assert.equal(await readFile(source, "utf8"), edited)
  assert.match(page.html, /<strong>receipt<\/strong>/)
  assert.match(page.markdown, /\*\*receipt\*\*/)
  assert.match(JSON.stringify(page.release.content.blocks), /receipt/)
  assert.deepEqual(page.release.sources[0].provenance, [
    { source: "licensing.mdx", revision: createHash("sha256").update(original).digest("hex") },
  ])
})
