import assert from "node:assert/strict"
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { capture, digest, loadProject, project } from "../packages/cli/src/project.ts"

test("Lenso AlertDialog TypeScript, Storybook and editorial Markdown share source records and independent evidence", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-lenso-enrichment-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "notes"))
  await copyFile("tests/fixtures/lenso-source-composition/alert-dialog.tsx.txt", join(root, "alert-dialog.tsx"))
  await copyFile("examples/storybook/content/sources/storybook-index.json", join(root, "stories.json"))
  await writeFile(join(root, "notes/alert-dialog.md"), "# Alert dialog\n\nConfirm the irreversible action.")
  await writeFile(join(root, "docs.config.ts"), `
import { defineCollection, defineTemplate, enrichSource, files } from "@docs-sdk-dev/core/authoring"
import { storybook } from "@docs-sdk-dev/core/sources"
import { components } from "@docs-sdk-dev/typescript"
const component = components({entry:"alert-dialog.tsx",select:["Default"],id:()=> "alert-dialog"})
const stories = storybook({index:"stories.json"})
const enriched = enrichSource(component, {as:"stories",from:stories,many:true,required:true,foreignKey:story => {
  if (story.title === "Components/Overlays/AlertDialog") return "alert-dialog"
  throw Error("Unmapped story")
}})
const documented = enrichSource(enriched, {as:"guide",from:files("notes/*.md"),required:true})
const template = defineTemplate({id:"reference",source:"docs.config.ts",sections:{
  overview: ({data}) => ({markdown: [data.component.name, ...data.component.props.map(prop=>prop.name), data.guide.body, ...data.stories.map(story=>story.name)].join("\\n\\n")})
}})
export default {collections:[defineCollection({id:"ui",from:documented,template}),defineCollection({id:"examples",from:stories})]}
`)
  async function compile() {
    const snapshot = await capture(root), cfg = await loadProject(root, snapshot)
    return { pages: await project(snapshot, cfg).compile(), facts: cfg.entities }
  }
  const initial = await compile()
  const page = initial.pages[0]!
  assert.equal(page.route, "/ui/alert-dialog/")
  const body = page.sections[0]!.artifacts[0]!.markdown
  for (const expected of ["withFields", "destructive", "Confirm the irreversible action.", "Default", "Statuses"]) assert.ok(body.includes(expected), expected)
  const story = initial.facts!.find(fact => fact.id.startsWith("storybook:") && fact.id.endsWith("--default"))!
  assert.ok(page.entities?.some(fact => fact.id === story.id))
  assert.ok(page.provenance.some(origin => origin.source === "stories.json" && origin.symbol === "stories"))
  assert.ok(page.provenance.some(origin => origin.source === "notes/alert-dialog.md" && origin.symbol === "guide"))
  const stories = JSON.parse(await readFile(join(root, "stories.json"), "utf8"))
  delete stories.entries["components-overlays-alertdialog--statuses"]
  await writeFile(join(root, "stories.json"), JSON.stringify(stories))
  const changed = await compile()
  assert.ok(!changed.pages[0]!.sections[0]!.artifacts[0]!.markdown.includes("Statuses"))
  assert.ok(!changed.facts!.some(fact => fact.id.endsWith("--statuses")))
  assert.equal(changed.pages[0]!.provenance.find(origin => origin.symbol === "stories")?.revision, digest(JSON.stringify(stories)))
})
