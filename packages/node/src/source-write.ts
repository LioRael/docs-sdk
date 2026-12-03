import { link, writeFile, mkdir, open, readFile, rename, rm, stat } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { randomUUID } from "node:crypto"
import { DocsError } from "@docs-sdk-dev/core"
import { digest } from "./project.js"

export async function withSourceLock<T>(root: string, run: () => Promise<T>) {
  const state = resolve(root, ".docs-sdk")
  await mkdir(state, { recursive: true })
  const lockPath = resolve(state, "template.lock")
  const lock = await open(lockPath, "wx").catch((error) => {
    if (error.code === "EEXIST")
      throw new DocsError("DOCS_WRITE_CONFLICT", "Another template writer holds the project lock.")
    throw error
  })
  try {
    return await run()
  } finally {
    await lock.close()
    await rm(lockPath, { force: true })
  }
}

export async function replaceSource(
  path: string,
  file: string,
  beforeRevision: string,
  candidate: string,
) {
  const temporary = resolve(dirname(path), ".template-" + randomUUID())
  try {
    const fileHandle = await open(temporary, "wx", (await stat(path)).mode & 0o777)
    try {
      await fileHandle.writeFile(candidate)
      await fileHandle.sync()
    } finally {
      await fileHandle.close()
    }
    if (digest(await readFile(path)) !== beforeRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed immediately before write.", {
        source: file,
      })
    await rename(temporary, path)
  } catch (error) {
    if (error instanceof DocsError) throw error
    throw new DocsError(
      "DOCS_WRITE_FAILED",
      `Unable to confirm the source write: ${String(error)}`,
      { source: file },
    )
  } finally {
    await rm(temporary, { force: true })
  }
}

/** Publish complete bytes without replacing a file that appeared since preview. */
export async function createSource(path: string, source: string) {
  const temporary = resolve(dirname(path), ".template-" + randomUUID())
  try {
    await writeFile(temporary, source, { flag: "wx" })
    await link(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}
