import { spawnSync } from "node:child_process"
import { readdir, readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { join } from "node:path"
import { writeWebPublication, type WebPublication } from "@docs-sdk-dev/node/internal/web-publication"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"

export function buildPublication(root = process.cwd(), output = ".docs-sdk/next-publication.json", options?: { privateOutput?: string }) {
  return writeWebPublication(root, output, undefined, options)
}

export async function publicationRedirects(file: string) {
  const { manifest }: WebPublication = JSON.parse(await readFile(file, "utf8"))
  return (manifest.redirects ?? []).map(({ from, to }) => ({
    source: from.replace(/\/$/, "") || "/", destination: to, permanent: true as const,
  }))
}

export async function checkNextRenderedAnchors(directory = ".next") {
  for (const entry of await readdir(join(directory, "server/app"), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue
    checkRenderedDocumentAnchors(await readFile(join(entry.parentPath, entry.name), "utf8"))
  }
}

export async function buildNext(args: readonly string[] = [], directory = ".next") {
  const next = createRequire(import.meta.url).resolve("next/dist/bin/next")
  const result = spawnSync(process.execPath, [next, "build", ...args], { stdio: "inherit" })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error("Next build failed.")
  await checkNextRenderedAnchors(directory)
}
