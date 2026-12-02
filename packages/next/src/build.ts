import { writeWebPublication } from "@docs-sdk-dev/node/internal/web-publication"

export function buildPublication(root = process.cwd(), output = ".docs-sdk/next-publication.json") {
  return writeWebPublication(root, output)
}
