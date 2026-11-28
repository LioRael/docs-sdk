import test from "node:test"
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)
const example = resolve("examples/fumadocs")

test("a generated Fumadocs collection renders the host component and projects the same MDX into portable help", async t => {
  const cwd = await mkdtemp(join(example, ".collection-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const dir = join(cwd, "content/support")
  await mkdir(dir, { recursive: true })
  const original = await readFile(join(example, "content/support/licensing.mdx"), "utf8")
  await writeFile(join(dir, "licensing.mdx"), original)
  async function generate() {
    const { stdout } = await run(process.execPath, ["--import", "tsx", "--import", join(example, "src/register-mdx.mjs"),
      join(example, "src/generated.mjs")], { cwd })
    return JSON.parse(stdout)
  }
  const [page] = await generate()
  assert.equal(page.url, "/support/licensing")
  assert.equal(page.title, "License renewal")
  assert.match(page.html, /<details><summary>Renewal window<\/summary><p>Keep your <strong>receipt<\/strong>/)
  assert.match(page.markdown, /> \*\*Renewal window\*\*[\s\S]*Contact the support team/)
  assert.deepEqual(page.losses, [{ target: "markdown", kind: "mdx-component", severity: "info", source: "licensing.mdx",
    line: 7, message: "<SupportNote> uses its static content projection." }])
  assert.equal(await readFile(join(dir, "licensing.mdx"), "utf8"), original)
  const moved = join(dir, "renewals.mdx")
  await rename(join(dir, "licensing.mdx"), moved)
  await writeFile(moved, original.replace("receipt", "invoice"))
  const next = await generate()
  assert.deepEqual(next.map((entry: { url: string }) => entry.url), ["/support/renewals"])
  assert.match(next[0].html, /<strong>invoice<\/strong>/)
  assert.match(next[0].markdown, /\*\*invoice\*\*/)
  assert.match(JSON.stringify(page.release.content.blocks), /receipt/)
  assert.equal(next[0].losses[0].source, "renewals.mdx")
})
