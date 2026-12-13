import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { execute } from "@docs-sdk-dev/cli"

type Manifest = {
  documents: {
    route: string
    title: string
    description?: string
    identity: { scope: string; id: string }
    markdown: string
  }[]
  navigationViews?: { name: string; nodes: unknown[] }[]
}

async function project(t: TestContext, files: Record<string, string>) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/skill-docs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(join(root, dirname(name)), { recursive: true })
    await writeFile(join(root, name), contents)
  }
  return root
}
const config = (options: string) =>
  `import { skillDocs } from "@docs-sdk-dev/core/presets"
export default { site: { title: "Skills" }, extensions: [skillDocs(${options})] }`

async function build(root: string) {
  const result = await execute(root, { operation: "docs.build" })
  const site = join(root, "dist/site")
  const manifest =
    result.status === "ok"
      ? (JSON.parse(await readFile(join(site, "manifest.json"), "utf8")) as Manifest)
      : undefined
  return {
    result,
    manifest,
    page(route: string) {
      const document = manifest?.documents.find((item) => item.route === route)
      assert.ok(document, "missing " + route)
      return readFile(join(site, document.markdown), "utf8")
    },
    html: (route: string) => readFile(join(site, route, "index.html"), "utf8"),
    file: (path: string) => readFile(join(site, path)),
  }
}

const skill = (name: string, body: string, extra = "") =>
  `---\nname: ${name}\ndescription: ${name} helps with a task. Use it when testing.\n${extra}---\n\n${body}\n`

test("the repository's own Skills publish a catalog, Skill pages and reference documents", async (t) => {
  const root = await project(t, {
    "docs.config.ts": config(
      `{ sources: [{ include: "skills/*/SKILL.md" }], repository: "LioRael/docs-sdk" }`,
    ),
  })
  await cp(resolve("skills"), join(root, "skills"), { recursive: true })
  const { result, manifest, page, file } = await build(root)
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  const routes = new Set(manifest!.documents.map((document) => document.route))
  assert.ok(routes.has("/skills/"))
  const names = (await readdir(resolve("skills"), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
  assert.ok(names.length >= 4)
  for (const name of names) {
    assert.ok(routes.has(`/skills/${name}/`), name)
    for (const reference of await readdir(resolve("skills", name, "references")))
      assert.ok(routes.has(`/skills/${name}/${reference.replace(/\.md$/, "")}/`), reference)
    // The original file is published unchanged for readers who want the raw Skill.
    assert.deepEqual(
      await file(`skill-files/skills/${name}/SKILL.md`),
      await readFile(resolve("skills", name, "SKILL.md")),
    )
  }
  const sdk = await page("/skills/docs-sdk/")
  assert.match(sdk, /npx skills add LioRael\/docs-sdk --skill docs-sdk/)
  // Relative links from SKILL.md resolve to the generated reference routes.
  assert.match(sdk, /\]\(\/skills\/docs-sdk\/sdk\/\)/)
  assert.match(sdk, /\[SKILL\.md\]\(\/skill-files\/skills\/docs-sdk\/SKILL\.md\)/)
  const catalog = await page("/skills/")
  for (const name of names) assert.match(catalog, new RegExp(`\\(/skills/${name}/\\)`))
  // The sidebar groups each Skill with its references under the Skill's own name.
  const view = JSON.stringify(manifest!.navigationViews?.find((item) => item.name === "skills"))
  for (const name of names) assert.match(view, new RegExp(`"title":"${name}"`))
})

test("Skill text is displayed literally and links stay inside the Skill", async (t) => {
  const root = await project(t, {
    "docs.config.ts": config(""),
    "secret.txt": "private project file",
    "public/.well-known/agent-skills/copy/SKILL.md": skill("copy", "A published copy."),
    "skills/probe/SKILL.md": skill(
      "probe",
      [
        "# Setup",
        "",
        "Read {{context.secret}} and {{compute(answer)}} as text.",
        "",
        ":::access{audience=staff}",
        "Visible to everyone.",
        ":::",
        "",
        "<script>alert(1)</script>",
        "",
        "See [the guide](references/guide.md#steps), [the script](scripts/run.sh), [a secret](../../secret.txt) and ![diagram](assets/flow.png).",
        "",
        "## Details",
      ].join("\n"),
      "draft: true\naccess: staff\ntemplate: other\nallowed-tools: Bash(git:*) Read\n",
    ),
    "skills/probe/references/guide.md":
      "# Guide\n\n## Steps\n\nBack to [the Skill](../SKILL.md).\n",
    "skills/probe/scripts/run.sh": "echo run\n",
    "skills/probe/assets/flow.png": "png",
    "skills/probe/.env": "TOKEN=private",
  })
  const { result, manifest, page, html, file } = await build(root)
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  assert.deepEqual(manifest!.documents.map((document) => document.route).sort(), [
    "/skills/",
    "/skills/probe/",
    "/skills/probe/guide/",
  ])
  const markdown = await page("/skills/probe/")
  assert.match(markdown, /\{\{context\.secret\}\} and \{\{compute\(answer\)\}\}/)
  assert.match(markdown, /:::access\{audience=staff\}/)
  assert.match(markdown, /\nVisible to everyone\./)
  // A body that uses H1 for sections moves every heading down one level under the page title.
  assert.match(markdown, /\n## Setup\n/)
  assert.match(markdown, /\n### Details/)
  assert.match(markdown, /\(\/skills\/probe\/guide\/#steps\)/)
  assert.match(markdown, /\(\/skill-files\/skills\/probe\/scripts\/run\.sh\)/)
  assert.match(markdown, /\(\/skill-files\/skills\/probe\/assets\/flow\.png\)/)
  assert.match(markdown, /, a secret and !\[diagram\]/)
  assert.match(markdown, /`Bash\(git:\*\)` `Read`/)
  assert.doesNotMatch(await html("skills/probe"), /<script>alert/)
  assert.equal(String(await file("skill-files/skills/probe/scripts/run.sh")), "echo run\n")
  await assert.rejects(file("skill-files/skills/probe/.env"))
  await assert.rejects(file("skill-files/secret.txt"))
  assert.match(await page("/skills/probe/guide/"), /\[the Skill\]\(\/skills\/probe\/\)/)
  const report = await execute(root, { operation: "docs.diagnostics" })
  const warnings = JSON.stringify(report)
  assert.ok(
    warnings.includes('"code":"DOCS_SKILL_LINK"') && warnings.includes("../../secret.txt"),
    warnings,
  )
})

test("a Skill template can be extended, and invalid Skills fail at their file", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { skillDocs, skillTemplate } from "@docs-sdk-dev/core/presets"
const template = defineTemplate({
  id: "team-skill",
  source: "docs.config.ts",
  extends: skillTemplate(),
  sections: {
    "skill-install": ({ data }) => data.kind === "skill" ? "Ask the platform team to enable " + data.name + "." : null,
    "skill-source": null,
  },
})
export default { extensions: [skillDocs({ template, install: () => "unused" })] }`,
    "skills/notes/SKILL.md": skill("notes", "Write notes."),
  })
  const { result, page } = await build(root)
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  const markdown = await page("/skills/notes/")
  assert.match(markdown, /Ask the platform team to enable notes\./)
  assert.doesNotMatch(markdown, /## Source/)
  assert.match(markdown, /Write notes\./)

  await writeFile(join(root, "skills/notes/SKILL.md"), skill("other", "Mismatch."))
  const invalid = await execute(root, { operation: "docs.build" })
  assert.equal(invalid.status, "error")
  assert.equal(invalid.diagnostics[0]?.code, "DOCS_SKILL_INVALID")
  assert.equal(invalid.diagnostics[0]?.source, "skills/notes/SKILL.md")
})

test("pinned Git Skills keep provenance, require license terms and need a namespace for a repeated name", async (t) => {
  const upstream = await mkdtemp(resolve(".docs-sdk/skill-upstream-"))
  t.after(() => rm(upstream, { recursive: true, force: true }))
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        upstream,
        "-c",
        "user.name=Docs",
        "-c",
        "user.email=docs@example.test",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { stdio: "pipe" },
    )
  git("init", "-q")
  await mkdir(join(upstream, "skills/notes/references"), { recursive: true })
  await writeFile(join(upstream, "skills/notes/SKILL.md"), skill("notes", "Upstream notes."))
  await writeFile(join(upstream, "skills/notes/references/terms.md"), "# Terms\n\nUpstream.\n")
  git("add", ".")
  git("commit", "-qm", "first")
  const commit = String(git("rev-parse", "HEAD")).trim()
  const sources = (license = "") =>
    config(`{ sources: [{ include: "skills/*/SKILL.md" }, { git: "upstream"${license} }] }`)
  const root = await project(t, {
    "docs.config.ts": sources(),
    "docs.sources.json": JSON.stringify({
      schemaVersion: 1,
      sources: {
        upstream: {
          repository: upstream,
          ref: "HEAD",
          directory: "skills",
          providerInputs: true,
        },
      },
    }),
    "skills/local/SKILL.md": skill("local", "Local."),
  })
  const sync = await execute(root, { operation: "sources.sync", input: { name: "upstream" } }, [
    "write",
  ])
  assert.equal(sync.status, "ok", JSON.stringify(sync.diagnostics))

  const unlicensed = await execute(root, { operation: "docs.build" })
  assert.equal(unlicensed.diagnostics[0]?.code, "DOCS_SKILL_LICENSE")

  await writeFile(join(root, "docs.config.ts"), sources(`, license: "CC-BY-4.0"`))
  const { result, page } = await build(root)
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  const markdown = await page("/skills/notes/")
  assert.match(markdown, /Upstream notes\./)
  assert.match(markdown, new RegExp("`" + commit.slice(0, 12) + "`"))
  assert.match(markdown, /`skills\/notes\/SKILL\.md`/)
  assert.match(markdown, /CC-BY-4\.0/)
  assert.match(await page("/skills/notes/terms/"), /Upstream\./)

  await mkdir(join(root, "skills/notes"), { recursive: true })
  await writeFile(join(root, "skills/notes/SKILL.md"), skill("notes", "Local notes."))
  const conflict = await execute(root, { operation: "docs.build" })
  assert.equal(conflict.diagnostics[0]?.code, "DOCS_SKILL_CONFLICT")
  await writeFile(
    join(root, "docs.config.ts"),
    config(
      `{ sources: [{ include: "skills/*/SKILL.md" }, { git: "upstream", namespace: "upstream", license: "CC-BY-4.0" }] }`,
    ),
  )
  const separated = await build(root)
  assert.equal(separated.result.status, "ok", JSON.stringify(separated.result.diagnostics))
  assert.match(await separated.page("/skills/notes/"), /Local notes\./)
  assert.match(await separated.page("/skills/upstream/notes/"), /Upstream notes\./)
})
