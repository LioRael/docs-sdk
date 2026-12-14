import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { documentMarkdown } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "@docs-sdk-dev/node/internal/project"

function snippet(page: string, language: string, path?: string) {
  const marker = "```" + language + (path ? ' title="' + path + '"' : "")
  const offset = page.indexOf(marker + "\n")
  assert.notEqual(offset, -1, marker)
  return page.slice(offset + marker.length + 1).split("\n```", 1)[0]!
}

for (const locale of ["en", "zh-CN"]) {
  test(`published composition recipes compile unchanged (${locale})`, async (t) => {
    const site = resolve("apps/web/content/pages/site", locale === "en" ? "." : "@locale=zh-CN")
    const authoring = resolve(
      "apps/web/content/pages/site/authoring",
      locale === "en" ? "." : "@locale=zh-CN",
      "shared-values.md",
    )
    const [values, composition] = await Promise.all([
      readFile(authoring, "utf8"),
      readFile(join(site, "composition.md"), "utf8"),
    ])
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/composition-docs-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    async function put(file: string, content: string) {
      const path = join(root, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, content + "\n")
    }
    async function compile() {
      const snapshot = await capture(root)
      return project(snapshot, await loadProject(root, snapshot)).compile()
    }

    const value = "content/value.json"
    const originalVersion = snippet(values, "json", value)
    assert.match(originalVersion, /1\.2\.3/)
    // Read the prose example next to the shared Value file, not an unrelated Markdown fence.
    const prose = snippet(values.slice(values.indexOf(originalVersion)), "markdown")
    for (const id of ["install", "update"]) {
      await put(`content/pages/release/${id}.md`, `# ${id}\n\n${prose}`)
    }
    await put(value, originalVersion)
    const guide = "content/pages/guide/"
    await put(guide + "_shared/note.mdx", snippet(composition, "mdx", guide + "_shared/note.mdx"))
    for (const id of ["start", "admin"]) {
      const path = guide + id + ".mdx"
      await put(path, `# ${id}\n\n${snippet(composition, "mdx", path)}`)
    }

    const content = (pages: Awaited<ReturnType<typeof compile>>, id: string) => {
      const page = pages.find(({ identity }) => identity.id === id)
      assert.ok(page, id)
      return documentMarkdown(page)
    }
    const pages = await compile()
    assert.deepEqual(pages.map(({ identity }) => identity.id).sort(), [
      "admin",
      "install",
      "start",
      "update",
    ])
    for (const id of ["install", "update"])
      assert.match(content(pages, id), /1\.2\.3.*npm|npm.*1\.2\.3/)
    const [reader, admin] = locale === "en" ? [/Readers/, /Admins/] : [/读者/, /管理员/]
    assert.match(content(pages, "start"), reader!)
    assert.doesNotMatch(content(pages, "start"), admin!)
    assert.match(content(pages, "admin"), admin!)
    assert.doesNotMatch(content(pages, "admin"), reader!)

    await put(value, originalVersion.replace("1.2.3", "2.0.0"))
    const updated = await compile()
    for (const id of ["install", "update"]) assert.match(content(updated, id), /2\.0\.0/)
  })
}

for (const locale of ["en", "zh-CN"]) {
  test(`the published Tabs preference recipe compiles both authored panels (${locale})`, async (t) => {
    const sdk = resolve("apps/web/content/pages/sdk", locale === "en" ? "." : "@locale=zh-CN")
    const guide = await readFile(join(sdk, "context.md"), "utf8")
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/tabs-recipe-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    const files = [
      ["content/contexts/runtime.context.ts", snippet(guide, "ts", "runtime.context.ts")],
      ["docs.config.ts", snippet(guide, "ts", "bound-tabs/docs.config.ts")],
      [
        "content/pages/runtime.mdx",
        "# Runtime\n\n" + snippet(guide, "mdx", "content/pages/runtime.mdx"),
      ],
    ] as const
    for (const [file, body] of files) {
      const path = join(root, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, body + "\n")
    }
    const snapshot = await capture(root)
    const pages = await project(snapshot, await loadProject(root, snapshot)).compile()
    const page = pages.find(({ identity }) => identity.id === "runtime")
    assert.ok(page)
    const markdown = documentMarkdown(page)
    const marker = locale === "en" ? "Run this example with " : "用 "
    assert.ok(markdown.includes(marker + "Node.js"))
    assert.ok(markdown.includes(marker + "Bun"))
    assert.match(markdown, /\*\*Node\.js\*\*/)
    assert.match(markdown, /\*\*Bun\*\*/)
    assert.doesNotMatch(markdown, /<Tabs?\b/)
  })
}
