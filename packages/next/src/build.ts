import { readFile } from "node:fs/promises"
import { writeWebPublication, type WebPublication } from "@docs-sdk-dev/node/internal/web-publication"

export function buildPublication(root = process.cwd(), output = ".docs-sdk/next-publication.json") {
  return writeWebPublication(root, output)
}

export async function publicationRedirects(file: string) {
  const { manifest }: WebPublication = JSON.parse(await readFile(file, "utf8"))
  return (manifest.redirects ?? []).map(({ from, to }) => ({
    source: from.replace(/\/$/, "") || "/", destination: to, permanent: true as const,
  }))
}
