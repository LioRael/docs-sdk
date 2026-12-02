import { copyFile, mkdir, readdir, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { documentMarkdown } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"
import manifest from "../packages/cli/package.json" with { type: "json" }

/**
 * The guides, as files the CLI package ships in docs/: an agent working in a project reads the documentation of the
 * installed version from node_modules, not the website, which may describe a newer one. Links between guides point
 * at the sibling files; other site links stay site paths. tests/packaged-docs.test.ts keeps the copy current.
 */
export async function packagedDocs(root: string) {
  const snapshot = await capture(root)
  const documents = (await project(snapshot, await loadProject(root, snapshot)).compile()).filter(document => document.identity.scope === "guide")
  const files = new Map<string, string>()
  const local = (text: string) => text.replace(/\]\(\/guide\/([a-z0-9.-]+)\/(#[^)]*)?\)/g, (_, id: string, hash = "") => `](./${id}.md${hash})`)
  for (const document of documents) files.set(`${document.identity.id}.md`, local(documentMarkdown(document)))
  files.set("index.md", [`# Docs SDK guides (@docs-sdk-dev/cli ${manifest.version})`, "",
    "The guides for this installed version. Read the guide for your task. `../llms.txt` covers everyday agent workflows. Run `docs guide --advanced` for the operation reference.", "",
    ...documents.map(document => `- [${document.title}](./${document.identity.id}.md)${document.description ? `: ${document.description}` : ""}`), ""].join("\n"))
  return files
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../", import.meta.url))
  const target = resolve(root, "packages/cli/docs")
  const files = await packagedDocs(root)
  await rm(target, { recursive: true, force: true })
  await mkdir(target, { recursive: true })
  for (const [name, text] of files) await writeFile(resolve(target, name), text)
  const skills = resolve(root, "skills")
  const packagedSkills = resolve(root, "packages/cli/skills")
  await rm(packagedSkills, { recursive: true, force: true })
  for (const skill of await readdir(skills, { withFileTypes: true })) {
    if (!skill.isDirectory()) continue
    await mkdir(resolve(packagedSkills, skill.name), { recursive: true })
    await copyFile(resolve(skills, skill.name, "SKILL.md"), resolve(packagedSkills, skill.name, "SKILL.md"))
  }
  console.log(JSON.stringify({ directory: "packages/cli/docs", files: (await readdir(target)).length }))
}
