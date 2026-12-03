import { isSoftwarePackageName } from "./module.js"
import { DocsError } from "./model.js"
import { isEntityId } from "./semantic.js"

export function doc(path: string, options: { section?: string } = {}) {
  const parts = path.split("/")
  if (parts.length < 2 || parts.some((part) => !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(part)))
    throw new DocsError(
      "DOCS_REFERENCE_INVALID",
      "Expected a document identity such as guide/installation.",
      { source: path },
    )
  return { scope: parts.slice(0, -1).join("/"), id: parts.at(-1)!, ...options }
}

export function entity(id: string) {
  if (!isEntityId(id))
    throw new DocsError("DOCS_REFERENCE_INVALID", "Expected a typed entity ID.", { source: id })
  return { entity: id }
}

/** A public export of a host-selected documentation module. */
export function packageDoc(name: string, exported: string) {
  if (!isSoftwarePackageName(name) || !exported.trim())
    throw new DocsError("DOCS_REFERENCE_INVALID", "Expected a package name and public export.")
  return { package: name, export: exported }
}

export type DocumentTarget = ReturnType<typeof doc> | ReturnType<typeof packageDoc>
export function include<Target extends DocumentTarget>(target: Target) {
  return { include: target }
}
export interface ContentView {
  id: string
  route?: string
  content: readonly ReturnType<typeof include>[]
}

export function reference(
  subject: ReturnType<typeof entity>,
  options: { select?: string; factRevision?: string } = {},
) {
  return { reference: { ...subject, ...options } }
}

/** Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection. */
export function classifyLink(href: string) {
  return href.startsWith("#")
    ? "anchor"
    : /^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)
      ? "external"
      : "internal"
}
