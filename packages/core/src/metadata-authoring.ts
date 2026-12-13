import { presentationItemsProblem, validPresentation } from "./folder-defaults.js"
import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"
import { DocsError, type Document } from "./model.js"
import type { MetadataInput, MetadataLayer, OgImageInput } from "./metadata.js"

/** Authored page fields have dedicated consumers and are excluded from custom metadata. */
export const pageFields = [
  "outline",
  "props",
  "state",
  "derivedState",
  "availability",
  "when",
  "title",
  "description",
  "draft",
  "order",
  "id",
  "slug",
  "route",
  "dimensions",
  "dimensionDefinitions",
  "scope",
  "derivedFrom",
  "references",
  "access",
  "editionAccess",
  "sectionAccess",
  "context",
  "navigation",
  "components",
  "metadataSchema",
  "metadata",
  "showMetadata",
  "openGraph",
  "twitter",
] as const

/** Graph and publication bookkeeping cannot become custom metadata through a page or schema. */
const reservedFields = new Set<string>([
  ...pageFields,
  "identity",
  "key",
  "variantId",
  "revision",
  "authored",
  "fingerprint",
  "provenance",
  "origin",
  "sourceRevision",
  "contentRevision",
  "buildRevision",
  "derivationDimensions",
  "derivationOverlay",
  "acknowledgedRevision",
  "tracking",
  "trackingState",
])

const authoringControls = new Set([
  "actions",
  "layout",
  "rendererProfile",
  "presentation",
  "template",
  "data",
  "sections",
  "sectionOrder",
  "overlay",
  "for",
  "upstreamRevision",
])

export function remainingPageFields(values: Readonly<Record<string, unknown>>) {
  return Object.fromEntries(Object.entries(values).filter(([key]) => !reservedFields.has(key)))
}

export function splitDocumentMetadata(authored: Readonly<Record<string, unknown>>, source: string) {
  const { actions, layout, rendererProfile, presentation: settings } = authored
  if (settings !== undefined && settings !== null && !validPresentation(settings))
    throw new DocsError(
      "DOCS_PAGE_INVALID",
      (object(settings) && presentationItemsProblem(settings.items)) ||
        "Use a boolean toc or outlineActions setting, a named sidebar, presentation items, or a document motion policy.",
      {
        source,
        field: "presentation",
      },
    )
  const presentation: NonNullable<Document["presentation"]> = {
    ...(validPresentation(settings) ? settings : {}),
    ...(Array.isArray(actions) && {
      actions: actions.flatMap((item: unknown) =>
        object(item) && typeof item.text === "string" && typeof item.href === "string"
          ? [{ text: item.text, href: item.href }]
          : [],
      ),
    }),
    ...((typeof layout === "string" || layout === false) && { layout }),
    ...(typeof rendererProfile === "string" && { rendererProfile }),
  }
  const entries = Object.entries(authored).filter(
    ([key, value]) =>
      value !== undefined && !reservedFields.has(key) && !authoringControls.has(key),
  )
  const meta = Object.fromEntries(
    entries.map(([field, value]) => {
      if (!json(value))
        throw new DocsError("DOCS_METADATA_INVALID", "Custom metadata must be a JSON value.", {
          source,
          field,
        })
      return [field, value] as const
    }),
  )
  return {
    ...(Object.keys(presentation).length && { presentation }),
    ...(Object.keys(meta).length && { meta }),
  }
}

export function validateMetadataDisplay(
  value: unknown,
  source: string,
  line?: number,
): readonly string[] | undefined {
  if (value === undefined) return
  if (
    !Array.isArray(value) ||
    new Set(value).size !== value.length ||
    value.some(
      (field) =>
        typeof field !== "string" ||
        !field.length ||
        field.trim() !== field ||
        reservedFields.has(field) ||
        authoringControls.has(field),
    )
  )
    throw new DocsError(
      "DOCS_METADATA_INVALID",
      "showMetadata must list distinct custom metadata fields.",
      { source, field: "showMetadata", line },
    )
  return value
}

export interface MetadataDefinition extends Omit<
  MetadataLayer,
  "source" | "convention" | "documentSource" | "directorySource"
> {
  readonly kind: "metadata"
}

/** Declare SEO defaults with optional publication context and document selectors. */
export function defineMetadata(
  value: MetadataInput,
  match: Omit<MetadataDefinition, "kind" | "value"> = {},
): MetadataDefinition {
  const { scope, context, document, priority } = match
  return { kind: "metadata", value, scope, context, document, priority }
}

export function metadataDefinition(value: unknown, source: string): MetadataDefinition {
  if (
    typeof value !== "object" ||
    value === null ||
    !("kind" in value) ||
    value.kind !== "metadata" ||
    !("value" in value) ||
    typeof value.value !== "object" ||
    value.value === null ||
    Array.isArray(value.value)
  )
    throw new DocsError(
      "DOCS_METADATA_INVALID",
      "Default-export a definition from defineMetadata().",
      { source },
    )
  validateMetadataInput(value.value, source)
  const definition = value as MetadataDefinition
  for (const field of ["scope", "document"] as const) {
    if (definition[field] !== undefined && !text(definition[field]))
      throw new DocsError("DOCS_METADATA_INVALID", "Expected a non-empty selector.", {
        source,
        field,
      })
  }
  if (definition.priority !== undefined && !Number.isFinite(definition.priority))
    throw new DocsError("DOCS_METADATA_INVALID", "Expected a finite priority.", {
      source,
      field: "priority",
    })
  if (definition.context !== undefined && !stringMap(definition.context))
    throw new DocsError("DOCS_METADATA_INVALID", "Expected a map of dimension names to values.", {
      source,
      field: "context",
    })
  return definition
}

const text = (value: unknown): value is string => typeof value === "string" && !!value.trim()
const singleLine = (value: unknown) => text(value) && !/[\r\n\x00-\x1f\x7f]/.test(value)
const bool = (value: unknown) => typeof value === "boolean"
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
const stringMap = (value: unknown) => object(value) && Object.values(value).every(singleLine)
const dimensions = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
const member =
  (...values: string[]) =>
  (value: unknown) =>
    typeof value === "string" && values.includes(value)
const nullable =
  (validate: Check): Check =>
  (value) =>
    value === null || validate(value)
const array =
  (validate: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every((item) => validate(item))
type Check = (value: unknown) => boolean
type Fields = Readonly<Record<string, Check>>

function shape(fields: Fields): Check {
  return (value) =>
    object(value) &&
    Object.entries(value).every(
      ([field, fieldValue]) =>
        Object.hasOwn(fields, field) && (fieldValue === undefined || fields[field]!(fieldValue)),
    )
}

const imageShape = shape({
  url: singleLine,
  alt: text,
  width: dimensions,
  height: dimensions,
  type: singleLine,
})
const staticImage: Check = (value) =>
  singleLine(value) || (object(value) && singleLine(value.url) && imageShape(value))
function json(value: unknown, visiting = new Set<object>()): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true
  if (typeof value === "number") return Number.isFinite(value)
  if ((!Array.isArray(value) && !object(value)) || visiting.has(value)) return false
  if (!Array.isArray(value) && ![null, Object.prototype].includes(Object.getPrototypeOf(value)))
    return false
  visiting.add(value)
  const valid = Object.values(value).every((item) => json(item, visiting))
  visiting.delete(value)
  return valid
}
const generatedShape = shape({
  generate: singleLine,
  renderer: singleLine,
  width: dimensions,
  height: dimensions,
  alt: text,
  props: (value) => object(value) && json(value),
  fallback: staticImage,
  failure: member("warn", "error"),
  mode: member("auto", "static", "dynamic"),
})
const generatedImage: Check = (value) =>
  object(value) && singleLine(value.generate) && generatedShape(value)
const selector = shape({ scope: singleLine, document: singleLine, context: stringMap })
const fields: Fields = {
  title: nullable(
    (value) =>
      text(value) ||
      shape({
        template: (value) => text(value) && value.includes("%s"),
        default: text,
        absolute: text,
      })(value),
  ),
  description: nullable(text),
  canonical: nullable(singleLine),
  openGraph: nullable(
    shape({
      title: nullable(text),
      description: nullable(text),
      siteName: nullable(text),
      type: member("website", "article"),
      image: nullable((value) => staticImage(value) || generatedImage(value)),
    }),
  ),
  twitter: nullable(
    shape({
      card: member("summary", "summary_large_image"),
      title: nullable(text),
      description: nullable(text),
      image: nullable(staticImage),
      site: nullable(singleLine),
      creator: nullable(singleLine),
    }),
  ),
  indexing: nullable(
    (value) =>
      bool(value) ||
      shape({
        latestVersion: bool,
        include: array(selector),
        exclude: array(selector),
      })(value),
  ),
  robots: nullable(
    shape({
      follow: bool,
      archive: bool,
      disallow: array(singleLine),
      allow: array(singleLine),
    }),
  ),
  jsonLd: nullable((value) => value === false || array(json)(value)),
}

export function validateMetadataInput(
  value: unknown,
  source: string,
  line?: number,
): MetadataInput {
  if (!object(value))
    throw new DocsError("DOCS_METADATA_INVALID", "Expected an SEO metadata object.", {
      source,
      field: "metadata",
      line,
    })
  for (const [field, fieldValue] of Object.entries(value)) {
    if (!Object.hasOwn(fields, field) || (fieldValue !== undefined && !fields[field]!(fieldValue)))
      throw new DocsError("DOCS_METADATA_INVALID", `Invalid value for metadata.${field}.`, {
        source,
        field,
        line,
      })
  }
  return value as MetadataInput
}

/** Authored image references use the same access dependencies as other publication assets. */
export function metadataImageReferences(metadata?: MetadataInput) {
  function url(image?: OgImageInput) {
    if (!image || image === "auto") return undefined
    if (typeof image === "string") return image
    if ("url" in image) return image.url
    return typeof image.fallback === "string" ? image.fallback : image.fallback?.url
  }
  const image = metadata?.openGraph?.image
  const props = image && typeof image === "object" && "generate" in image ? image.props : undefined
  return [
    url(image),
    url(metadata?.twitter?.image),
    props?.logo,
    ...(Array.isArray(props?.fonts) ? props.fonts : []),
  ].filter((value): value is string => typeof value === "string")
}
