import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { dirname, resolve } from "node:path"
import { DocsError } from "@docs-sdk-dev/core"

/**
 * Replace the files of a host's generated route directory. Every existing file must start with `signature`, so an
 * author-owned route is never overwritten or removed. Unchanged files keep their timestamps for the host's watcher.
 */
export async function writeGeneratedRoutes(
  group: string,
  files: ReadonlyMap<string, string>,
  { signature, code }: { signature: string; code: string },
) {
  const error = (source: string, message: string) => new DocsError(code, message, { source })
  const prior = new Map<string, string>()
  async function collect(directory: string) {
    const state = await lstat(directory).catch((failure: NodeJS.ErrnoException) => {
      if (failure.code !== "ENOENT") throw failure
    })
    if (!state) return
    if (!state.isDirectory()) throw error(directory, "Expected a generated route directory.")
    for (const child of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, child.name)
      if (child.isDirectory()) await collect(path)
      else if (child.isFile()) {
        const text = await readFile(path, "utf8")
        if (!text.startsWith(signature))
          throw error(path, "The generated route directory contains an author-owned route.")
        prior.set(path, text)
      } else throw error(path, "The generated route directory contains an author-owned entry.")
    }
  }
  await collect(group)
  for (const [file, text] of files) {
    if (!text.startsWith(signature)) throw error(file, "Expected a generated route.")
    if (prior.get(file) === text) continue
    await mkdir(dirname(file), { recursive: true })
    if (!prior.has(file)) await writeFile(file, text, { flag: "wx" })
    else {
      const candidate = file + "." + randomUUID()
      try {
        await writeFile(candidate, text, { flag: "wx" })
        await rename(candidate, file)
      } finally {
        await rm(candidate, { force: true })
      }
    }
  }
  for (const file of prior.keys()) if (!files.has(file)) await rm(file)
}
