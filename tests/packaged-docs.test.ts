import test from "node:test"
import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { posix } from "node:path"
import { commands, utilityCommands } from "@docs-sdk-dev/cli"
import { packagedManuals } from "../scripts/package-docs.ts"

test("SDK packages ship their current product guides with relative links", async () => {
  const manuals = await packagedManuals(process.cwd())
  for (const [name, manual] of manuals) {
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
  const site = manuals.get("site")
  assert.ok(site)
  const index = site.get("index.md")!
  for (const guide of ["authoring", "editions", "search", "navigation", "appearance"])
    for (const prefix of ["", "zh-CN/"]) {
      const path = `${prefix}site/${guide}.md`
      assert.ok(index.includes(`(./${path})`) && site.get(path)?.trim(), path)
    }
  assert.ok(
    [...site.values()].reduce((bytes, text) => bytes + Buffer.byteLength(text), 0) < 128 * 1024,
  )
})

test("the Git-installed Skills have reachable references and use supported CLI commands", async () => {
  const names = ["docs-framework", "docs-sdk", "docs-site", "product-docs"]
  assert.deepEqual((await readdir("skills")).sort(), names)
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
      contents.set(path, source)
    }
    const front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(contents.get("SKILL.md")!)
    assert.ok(front && front[1] === name && front[2]!.length > 40)
    // Keep unconditional reads small without coupling CI to a particular tokenizer.
    assert.ok(
      Buffer.byteLength(contents.get("SKILL.md")!) <= 2048,
      `Move task-specific detail out of ${name}/SKILL.md`,
    )
    if (name === "docs-site")
      for (const path of ["SKILL.md", "references/site.md"]) {
        const source = contents.get(path)!
        assert.ok(source.includes("node_modules/@docs-sdk-dev/site/docs/index.md"))
        assert.ok(source.includes("https://docs-sdk.dev/content/site/authoring/index.md"))
      }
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
})
