import type { Arguments } from "./content-schema.js"
import { isSoftwarePackageName } from "./module.js"
import { DocsError } from "./model.js"
import { isEntityId, isExactVariantId, type EntityVariant } from "./semantic.js"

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
export function include<Target extends DocumentTarget>(
  target: Target,
  options: { with?: Arguments; key?: string; dimensions?: Record<string, string> } = {},
) {
  return { include: target, ...options }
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

export const entityRevisionDomains = ["fact", "provenance", "variant"] as const
export type EntityRevisionDomain = (typeof entityRevisionDomains)[number]

export interface RevisionPin<Domain extends string> {
  variant: string
  domain: Domain
  version: 1
  revision: string
}

export type EntityRevisionPin = RevisionPin<EntityRevisionDomain>

export interface PageReference {
  object: string
  pin?: EntityRevisionPin
}

export function entityRevision(variant: EntityVariant, domain: EntityRevisionDomain) {
  switch (domain) {
    case "fact":
      return variant.factRevision
    case "provenance":
      return variant.provenanceRevision
    case "variant":
      return variant.revision
  }
}

export function matchesEntityPin(pin: EntityRevisionPin, variant: EntityVariant) {
  return (
    pin.version === 1 &&
    pin.variant === variant.variantId &&
    pin.revision === entityRevision(variant, pin.domain)
  )
}

/** Normalize the portable citation used by page frontmatter and inherited folder defaults. */
export function pageReference(value: unknown): PageReference | undefined {
  const item = typeof value === "string" ? { object: value } : value
  if (
    !item ||
    typeof item !== "object" ||
    !("object" in item) ||
    typeof item.object !== "string" ||
    !isEntityId(item.object.trim()) ||
    Object.keys(item).some((key) => key !== "object" && key !== "pin")
  )
    return undefined
  const object = item.object.trim()
  if (!("pin" in item) || item.pin === undefined) return { object }
  const pin = item.pin as NonNullable<PageReference["pin"]>
  if (
    !pin ||
    typeof pin !== "object" ||
    !Object.hasOwn(pin, "variant") ||
    !Object.hasOwn(pin, "domain") ||
    !Object.hasOwn(pin, "version") ||
    !Object.hasOwn(pin, "revision") ||
    Object.keys(pin).length !== 4 ||
    typeof pin.variant !== "string" ||
    pin.variant.split("@", 1)[0] !== object ||
    !isExactVariantId(pin.variant) ||
    !entityRevisionDomains.includes(pin.domain) ||
    pin.version !== 1 ||
    typeof pin.revision !== "string" ||
    !pin.revision.trim()
  )
    return undefined
  return { object, pin }
}
