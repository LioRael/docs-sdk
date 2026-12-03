import test from "node:test"
import assert from "node:assert/strict"
import { access, readdir, readFile } from "node:fs/promises"
import { posix } from "node:path"
import { openPackageDocs } from "@docs-sdk-dev/reader/node"
import { commands, utilityCommands } from "@docs-sdk-dev/cli"
import { packagedDocs } from "../scripts/package-docs.ts"

test("the CLI package ships the current guides, linked to each other as files", async () => {
  const expected = await packagedDocs(process.cwd())
  const localFiles = await readdir("packages/cli/docs", { recursive: true, withFileTypes: true })
  const guidePaths = localFiles
    .filter((entry) => entry.isFile())
    .map((entry) => posix.relative("packages/cli/docs", posix.join(entry.parentPath, entry.name)))
    .filter((path) => !/^[a-f0-9]{64}\//.test(path))
  assert.deepEqual(
    guidePaths.sort(),
    [...expected.keys()].sort(),
    "Run bun run docs:package after changing guides.",
  )
  for (const [name, text] of expected) {
    assert.equal(
      await readFile(`packages/cli/docs/${name}`, "utf8"),
      text,
      `${name}: run bun run docs:package.`,
    )
    const prose = text.replace(/^```[^\n]*\n[\s\S]*?^```/gm, "")
    for (const [, href] of prose.matchAll(/\]\(([^):#\s]+\.md)(?:#[^)]*)?\)/g)) {
      assert.ok(expected.has(posix.join(posix.dirname(name), href!)), `${name} links ${href}`)
    }
  }
  const opened = await openPackageDocs("@docs-sdk-dev/cli", { from: import.meta.url })
  assert.equal(opened.status, "opened")
  const guide = await opened.docs.readExport("installation")
  assert.equal(guide.status, "exact")
  assert.equal(guide.kind, "markdown")
  assert.match(guide.value.markdown, /npm create docs-sdk/)
  const pkg = JSON.parse(await readFile("packages/cli/package.json", "utf8")) as { files: string[] }
  assert.ok(
    pkg.files.includes("docs") && pkg.files.includes("skills"),
    "docs and skills are published with the package",
  )
})

test("the shipped skill is valid and names only commands the CLI has", async () => {
  const skill = await readFile("skills/docs-sdk/SKILL.md", "utf8")
  assert.equal(
    await readFile("packages/cli/skills/docs-sdk/SKILL.md", "utf8"),
    skill,
    "the package ships the repository's skill (skills/docs-sdk, where npx skills add finds it); run bun run docs:package",
  )
  const references = await readdir("skills/docs-sdk/references")
  const shipped = await readdir("packages/cli/skills/docs-sdk/references")
  assert.deepEqual(shipped.sort(), references.sort())
  for (const name of references) {
    assert.ok(
      skill.includes("(references/" + name + ")"),
      name + " must be reachable from the skill",
    )
    assert.equal(
      await readFile("packages/cli/skills/docs-sdk/references/" + name, "utf8"),
      await readFile("skills/docs-sdk/references/" + name, "utf8"),
    )
  }
  const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(skill)
  assert.ok(
    front && front[1] === "docs-sdk" && front[2]!.length > 40,
    "frontmatter names the skill and says when to use it",
  )
  const known = new Set([...commands, ...utilityCommands].map((command) => command.name))
  const used = [...skill.matchAll(/`(?:bun run )?docs ([a-z]+)/g)].map((match) => match[1]!)
  assert.ok(["dev", "build", "context", "check"].every((command) => used.includes(command)))
  assert.deepEqual(
    used.filter((name) => !known.has(name)),
    [],
    "every command the skill teaches exists",
  )
  for (const path of ["llms.txt", "docs/index.md", "skills/docs-sdk/SKILL.md"])
    await access(`packages/cli/${path}`)
})

test("the CLI ships every framework migration skill with the current source instructions", async () => {
  const names = (await readdir("skills"))
    .filter((name) => name.startsWith("docs-sdk-migrate-"))
    .sort()
  assert.deepEqual(
    names,
    ["docusaurus", "fumadocs", "mintlify", "nextra", "starlight", "vitepress"].map(
      (name) => "docs-sdk-migrate-" + name,
    ),
  )
  for (const name of names) {
    const skill = await readFile("skills/" + name + "/SKILL.md", "utf8")
    assert.ok(skill.startsWith("---\nname: " + name + "\ndescription: "))
    assert.equal(await readFile("packages/cli/skills/" + name + "/SKILL.md", "utf8"), skill)
  }
})
