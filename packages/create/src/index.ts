import { cp, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises"
import { basename, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * create-docs-sdk: a new documentation project with its pages as files, the site and the agent setup, depending on
 * the Docs SDK packages of this release. It writes only into a new or empty folder.
 */
const own = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
const template = fileURLToPath(new URL("../template/", import.meta.url))

/** Create a project in `target`; returns the files written, relative to it. */
export async function createProject(target: string, options: { name?: string; version?: string } = {}) {
  const directory = resolve(target)
  await mkdir(directory, { recursive: true })
  const existing = (await readdir(directory)).filter(name => name !== ".git")
  if (existing.length) throw new Error(`${target} is not empty. Choose a new folder.`)
  const name = (options.name ?? basename(directory)).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-._]+/, "") || "docs"
  const version = options.version ?? own.version
  await cp(template, directory, { recursive: true })
  // npm never publishes a file named .gitignore, so the template carries it as gitignore.
  await rename(join(directory, "gitignore"), join(directory, ".gitignore"))
  const written: string[] = []
  async function fill(folder: string) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) await fill(path)
      else {
        const text = await readFile(path, "utf8")
        await writeFile(path, text.replaceAll("{{name}}", name).replaceAll("{{version}}", version))
        written.push(relative(directory, path))
      }
    }
  }
  await fill(directory)
  return written.sort()
}

