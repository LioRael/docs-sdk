import { DocsError } from "./model.js"
import { isEntityId } from "./semantic.js"

export function doc(path: string, options: { section?: string } = {}) {
  const parts = path.split("/")
  if (parts.length < 2 || parts.some(part => !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(part)))
    throw new DocsError("DOCS_REFERENCE_INVALID", "Expected a document identity such as guide/installation.", { source: path })
  return { scope: parts.slice(0, -1).join("/"), id: parts.at(-1)!, ...options }
}

export function entity(id: string) {
  if (!isEntityId(id)) throw new DocsError("DOCS_REFERENCE_INVALID", "Expected a typed entity ID.", { source: id })
  return { entity: id }
}
