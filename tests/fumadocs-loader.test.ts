import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHelpPortal } from "../examples/fumadocs/src/help.ts"

test("Fumadocs owns navigation while Docs SDK composes help from the resolved page", async t => {
  const directory = await mkdtemp(join(tmpdir(), "docs-sdk-fumadocs-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const original = await readFile("tests/fixtures/fumadocs/content/docs/faq.md", "utf8")
  const file = join(directory, "faq.md")
  await writeFile(file, original)
  const slugs = ["support", "licensing"]
  const portal = await createHelpPortal(file)
  const live = portal.readHelp(slugs)!
  assert.equal(live.url, "/handbook/support/licensing")
  assert.equal(live.title, "FAQ: common questions")
  assert.match(live.markdown, /MIT license/)
  assert.match(live.markdown, /Contact the support team/)
  assert.equal(portal.readHelp(["missing"]), undefined)
  assert.equal(portal.source.getPage(slugs)?.data.markdown, original)
  assert.match(JSON.stringify(portal.source.getPageTree()), /\/handbook\/support\/licensing/)
  assert.equal(await readFile(file, "utf8"), original)
  await writeFile(file, original.replace("MIT", "ISC"))
  assert.match((await createHelpPortal(file)).readHelp(slugs)!.markdown, /ISC license/)
  assert.match(JSON.stringify(live.release), /MIT license/)
})
