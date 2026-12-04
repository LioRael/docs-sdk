import type { ReadSource } from "@docs-sdk-dev/core"
import type { SourceCollection } from "@docs-sdk-dev/core/authoring"
import { createSourceSession } from "@docs-sdk-dev/node/sources"

export function readCollection<Data>(
  collection: Pick<SourceCollection<Data>, "id" | "scope" | "from">,
  read: ReadSource = async (path) => { throw Error("Unexpected fixture read: " + path) },
  files: string[] = [],
) {
  return createSourceSession(read, files, undefined, [collection]).select(collection)
}
