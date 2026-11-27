import { randomUUID } from "node:crypto"
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"
import { pinGitSource, restoreGitSource, type GitSourceLock } from "./git-source.js"

async function readLock(path: string) {
  return readFile(path, "utf8").catch(error => { if (error.code === "ENOENT") return null; throw error })
}

const sourceName = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
export async function updateGitSource(root: string, name: string, action: "sync" | "restore") {
  const config = join(root, "docs.sources.json")
  const original = await readFile(config, "utf8")
  const settings = JSON.parse(original)
  if (!sourceName.test(name) || settings?.schemaVersion !== 1 || !settings.sources || !Object.hasOwn(settings.sources, name))
    throw new DocsError("DOCS_GIT_SOURCE", "Expected a source registered in docs.sources.json.", { source: name })
  const spec = settings.sources[name]
  if (!spec || typeof spec.repository !== "string" || !spec.repository || typeof spec.ref !== "string" || !spec.ref
    || (spec.directory !== undefined && typeof spec.directory !== "string"))
    throw new DocsError("DOCS_GIT_SOURCE", "Expected a repository path, ref and optional directory.", { source: name })
  const repo = resolve(root, spec.repository)
  const file = name + ".git-lock.json"
  const path = join(root, file)
  const state = join(root, ".docs-sdk")
  await mkdir(state, { recursive: true })
  const writer = join(state, name + ".git-source.lock")
  const lock = await open(writer, "wx").catch(error => {
    if (error.code === "EEXIST") throw new DocsError("DOCS_WRITE_CONFLICT", "Another writer is updating this Git source.", { source: name })
    throw error
  })
  try {
    const previous = await readLock(path)
    if (action === "restore" && !previous) throw new DocsError("DOCS_GIT_SOURCE", "Missing tracked source lock. Sync this source first.", { source: file })
    const pin: GitSourceLock = action === "restore" ? JSON.parse(previous!) : await pinGitSource(repo, name, spec.ref, spec.directory)
    if (pin.source !== name || pin.directory !== (spec.directory ?? "")) throw new DocsError("DOCS_GIT_SOURCE", "Lock source or directory differs from its declaration.", { source: file })
    await restoreGitSource(repo, join(state, "git"), pin)
    const bytes = JSON.stringify(pin, null, 2) + "\n"
    if (await readFile(config, "utf8") !== original) throw new DocsError("DOCS_WRITE_CONFLICT", "Git source configuration changed during restoration.", { source: name })
    if (await readLock(path) !== previous) throw new DocsError("DOCS_WRITE_CONFLICT", "Tracked Git source lock changed during restoration.", { source: file })
    if (action === "sync" && bytes !== previous) {
      const candidate = join(state, randomUUID())
      try {
        await writeFile(candidate, bytes, { flag: "wx" })
        await rename(candidate, path)
      } finally { await rm(candidate, { force: true }) }
    }
    return { source: name, lock: file, commit: pin.commit, files: Object.keys(pin.files).length, ownership: "upstream" }
  } finally { try { await lock.close() } finally { await rm(writer) } }
}
