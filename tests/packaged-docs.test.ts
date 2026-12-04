import test from "node:test"
import assert from "node:assert/strict"
import { access, readdir, readFile } from "node:fs/promises"
import { posix } from "node:path"
import { openPackageDocs } from "@docs-sdk-dev/reader/node"
import { commands, utilityCommands } from "@docs-sdk-dev/cli"
import { packagedManuals } from "../scripts/package-docs.ts"

test("the CLI package ships the current guides, linked to each other as files", async () => {
  const manuals = await packagedManuals(process.cwd())
  const expected = manuals.get("cli")!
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
  for (const [name, manual] of manuals) {
    if (name === "cli") continue
    const folder = `packages/${name}`
    const pkg = JSON.parse(await readFile(`${folder}/package.json`, "utf8")) as {
      name: string
      version: string
      files: string[]
    }
    assert.ok(pkg.files.includes("docs"), pkg.name)
    const shipped = (await readdir(`${folder}/docs`, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => posix.relative(`${folder}/docs`, posix.join(entry.parentPath, entry.name)))
    assert.deepEqual(shipped.sort(), [...manual.keys()].sort(), `Regenerate the ${name} manual.`)
    for (const [path, text] of manual) {
      assert.equal(await readFile(`${folder}/docs/${path}`, "utf8"), text)
      const prose = text.replace(/^```[^\n]*\n[\s\S]*?^```/gm, "")
      for (const [, href] of prose.matchAll(/\]\(([^):#\s]+\.md)(?:#[^)]*)?\)/g))
        assert.ok(manual.has(posix.join(posix.dirname(path), href!)), `${path} links ${href}`)
    }
    assert.ok(manual.get("index.md")?.includes(`(${pkg.name} ${pkg.version})`))
  }
  for (const framework of ["solid", "react", "next"]) {
    const guide = manuals.get(framework)?.get("framework/hosts.md")
    assert.ok(guide, framework)
    assert.ok(guide.includes(`--framework ${framework}`))
    const otherHosts = ["solid", "react", "next"].filter((name) => name !== framework)
    assert.ok(otherHosts.every((name) => !guide.includes(`--framework ${name}`)))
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

test("the three independent Skills and their reachable references ship with the installed CLI", async () => {
  const names = ["docs-framework", "docs-sdk", "docs-site"]
  assert.deepEqual((await readdir("skills")).sort(), names)
  assert.deepEqual((await readdir("packages/cli/skills")).sort(), names)
  const known = new Set([...commands, ...utilityCommands].map((command) => command.name))
  for (const name of names) {
    const root = `skills/${name}`
    const all = [
      "SKILL.md",
      ...(await readdir(`${root}/references`)).map((file) => "references/" + file),
    ]
    const contents = new Map<string, string>()
    for (const path of all) {
      const source = await readFile(`${root}/${path}`, "utf8")
      assert.equal(await readFile(`packages/cli/${root}/${path}`, "utf8"), source)
      contents.set(path, source)
    }
    const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(contents.get("SKILL.md")!)
    assert.ok(front && front[1] === name && front[2]!.length > 40)
    const followed = new Set<string>()
    function follow(path: string) {
      if (followed.has(path)) return
      const text = contents.get(path)
      assert.ok(text, `${name} cannot resolve ${path}`)
      followed.add(path)
      for (const [, target] of text.matchAll(/\]\(([^):#\s]+\.md)(?:#[^)]*)?\)/g))
        follow(posix.join(posix.dirname(path), target!))
      const used = [...text.matchAll(/`(?:bun run )?docs ([a-z][a-z-]*)/g)].map(
        (match) => match[1]!,
      )
      assert.deepEqual(
        used.filter((command) => !known.has(command)),
        [],
      )
    }
    follow("SKILL.md")
    assert.deepEqual([...followed].sort(), all.sort())
  }
  for (const path of ["llms.txt", "docs/index.md"]) await access(`packages/cli/${path}`)
})
