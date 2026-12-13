import { defineCollection } from "./authoring.js"
import { defineExtension, type Extension } from "./extensions.js"
import { DocsError, type Template } from "./model.js"
import { markdownText } from "./skill-docs.js"
import { defineSource } from "./source.js"
import { inlineCode, type PageInput, type TemplateDefinition } from "./template.js"

/** One documented setting: a configuration field or an environment variable. */
export interface ReferenceField {
  /** Dotted path for nested configuration fields, or the variable name. */
  name: string
  /** Declared JSON Schema type, such as `string` or `string | number`. Absent when the source does not declare one. */
  type?: string
  /** Declared default, as JSON. Absent when the source does not declare one. */
  default?: string
  /** Declared by a JSON Schema `required` list. Absent when the source cannot say. */
  required?: boolean
  description?: string
  /** Allowed values from `enum` or `const`. */
  values?: readonly string[]
  /** Declared limits and formats, such as `minimum: 1` or `format: uri`. */
  constraints?: readonly string[]
  /** The value shown in an example file. It is an example, not a default. */
  example?: string
  deprecated?: boolean
}

export interface ReferencePageData {
  kind: "configuration" | "environment"
  title: string
  description?: string
  /** Project-relative path of the schema or example file. */
  source: string
  /** Content digest of the source file. */
  revision: string
  fields: readonly ReferenceField[]
}

export interface ReferenceDocsOptions {
  /** Project-relative JSON Schema, or for environment variables a `.env.example` file. */
  source: string
  /** Route scope and Collection ID. */
  scope?: string
  title?: string
  /** Introduction shown under the title. */
  description?: string
  /** Extend the default template or supply a complete replacement. */
  template?: Template<ReferencePageData>
  /** Stable name when the extension is enabled more than once. */
  instance?: string
}

const templateSource = "@docs-sdk-dev/core/presets"
const scopePattern = /^[a-z0-9]+(?:[.-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[.-][a-z0-9]+)*)*$/
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
const cell = (value: string) => markdownText(value).replace(/\|/g, "\\|")
const code = (value: string) => inlineCode(value.replace(/\s+/g, " ")).replace(/\|/g, "\\|")
const fail = (message: string, source: string, field?: string): never => {
  throw new DocsError("DOCS_SOURCE_INVALID", message, { source, ...(field && { field }) })
}

/** Real environment files hold secrets. Only example files and public schemas may be documented. */
function checkEnvironmentSource(path: string) {
  const name = path.split("/").at(-1)!
  if (/\.json$/i.test(name)) return
  if (!/^\.env\.(?:example|sample|template|defaults)$|\.env\.example$/i.test(name))
    fail(
      "Document environment variables from a .env.example file or a public JSON Schema, never from a real .env file.",
      path,
    )
}

function schemaType(schema: Record<string, unknown>): string | undefined {
  const type = schema.type
  if (typeof type === "string")
    return type === "array" && object(schema.items) && typeof schema.items.type === "string"
      ? schema.items.type + "[]"
      : type
  if (Array.isArray(type) && type.every((item) => typeof item === "string")) return type.join(" | ")
  const variants = (schema.anyOf ?? schema.oneOf) as unknown
  if (Array.isArray(variants)) {
    const types = variants.flatMap((item) => (object(item) ? (schemaType(item) ?? []) : []))
    return types.length === variants.length ? [...new Set(types)].join(" | ") : undefined
  }
}

const limits = [
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minLength",
  "maxLength",
  "pattern",
  "format",
  "minItems",
  "maxItems",
  "multipleOf",
] as const

/** Flatten JSON Schema properties into dotted fields. Local references resolve once per path, so cycles stop. */
export function schemaFields(root: unknown, source: string): ReferenceField[] {
  if (!object(root) || !object(root.properties))
    fail("Expected a JSON Schema with a properties object.", source, "properties")
  const resolveRef = (schema: Record<string, unknown>, seen: ReadonlySet<string>) => {
    const ref = schema.$ref
    if (typeof ref !== "string" || !ref.startsWith("#/") || seen.has(ref)) return { schema, seen }
    let target: unknown = root
    for (const part of ref.slice(2).split("/"))
      target = object(target) ? target[part.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined
    return object(target)
      ? { schema: { ...target, ...schema, $ref: undefined }, seen: new Set([...seen, ref]) }
      : { schema, seen }
  }
  const fields: ReferenceField[] = []
  const visit = (
    properties: Record<string, unknown>,
    required: unknown,
    prefix: string,
    seen: ReadonlySet<string>,
  ) => {
    const requiredNames = Array.isArray(required) ? required : []
    for (const [key, value] of Object.entries(properties)) {
      if (!object(value)) continue
      const name = prefix + key
      const resolved = resolveRef(value, seen)
      const schema = resolved.schema
      const values = Array.isArray(schema.enum)
        ? schema.enum.map((item) => JSON.stringify(item))
        : schema.const !== undefined
          ? [JSON.stringify(schema.const)]
          : undefined
      const constraints = limits.flatMap((limit) =>
        schema[limit] === undefined ? [] : [`${limit}: ${String(schema[limit])}`],
      )
      const type = schemaType(schema)
      fields.push({
        name,
        ...(type && { type }),
        ...(schema.default !== undefined && { default: JSON.stringify(schema.default) }),
        required: requiredNames.includes(key),
        ...(typeof schema.description === "string" && { description: schema.description }),
        ...(values?.length && { values }),
        ...(constraints.length && { constraints }),
        ...(schema.deprecated === true && { deprecated: true }),
      })
      if (object(schema.properties))
        visit(schema.properties, schema.required, name + ".", resolved.seen)
    }
  }
  const schema = root as Record<string, unknown>
  visit(schema.properties as Record<string, unknown>, schema.required, "", new Set())
  return fields
}

/**
 * Read variables from an example file. Comment lines directly above a variable describe it. Values are examples:
 * no type, default or required state is inferred from them.
 */
export function exampleFields(text: string): ReferenceField[] {
  const fields: ReferenceField[] = []
  let comments: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      comments = []
      continue
    }
    if (line.startsWith("#")) {
      comments.push(line.replace(/^#+\s?/, ""))
      continue
    }
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (match) {
      const value = match[2]!.replace(/\s+#.*$/, "").replace(/^(['"])(.*)\1$/, "$2")
      fields.push({
        name: match[1]!,
        ...(value && { example: value }),
        ...(comments.length && { description: comments.join(" ") }),
      })
    }
    comments = []
  }
  return fields
}

/** The default reference page: a table of fields with their declared facts. */
export function referenceTemplate(): Template<ReferencePageData> {
  return {
    id: "reference-docs.page",
    source: templateSource,
    revision: "1",
    presentation: {
      items: { source: { region: "outline.after", variant: "properties", label: "Source" } },
    },
    sections: [
      {
        id: "reference-intro",
        build: ({ data, source }) =>
          data.description
            ? { markdown: markdownText(data.description), source, literal: true }
            : null,
      },
      {
        id: "reference-fields",
        title: ({ data }) => (data.kind === "environment" ? "Variables" : "Fields"),
        build: ({ data, source }) => {
          if (!data.fields.length) return null
          const declared = (key: keyof ReferenceField) =>
            data.fields.some((field) => field[key] !== undefined)
          const columns = [
            ["Name", (field: ReferenceField) => code(field.name)],
            ...(declared("type")
              ? [["Type", (field: ReferenceField) => (field.type ? code(field.type) : "")] as const]
              : []),
            ...(declared("required") && data.kind === "configuration"
              ? [["Required", (field: ReferenceField) => (field.required ? "Yes" : "")] as const]
              : []),
            ...(declared("default")
              ? [
                  [
                    "Default",
                    (field: ReferenceField) => (field.default ? code(field.default) : ""),
                  ] as const,
                ]
              : []),
            ...(declared("example")
              ? [
                  [
                    "Example",
                    (field: ReferenceField) => (field.example ? code(field.example) : ""),
                  ] as const,
                ]
              : []),
            [
              "Description",
              (field: ReferenceField) =>
                [
                  field.deprecated ? "**Deprecated.**" : "",
                  field.description ? cell(field.description) : "",
                  field.values ? "One of " + field.values.map(code).join(", ") + "." : "",
                  field.constraints ? field.constraints.map(code).join(" ") : "",
                ]
                  .filter(Boolean)
                  .join(" "),
            ],
          ] as const
          const rows = data.fields.map(
            (field) => "| " + columns.map(([, value]) => value(field) || " ").join(" | ") + " |",
          )
          return {
            markdown: [
              "| " + columns.map(([label]) => label).join(" | ") + " |",
              "| " + columns.map(() => "---").join(" | ") + " |",
              ...rows,
            ].join("\n"),
            source,
            literal: true,
          }
        },
      },
    ],
  }
}

let sharedTemplate: Template<ReferencePageData> | undefined

function referenceDocs(
  kind: ReferencePageData["kind"],
  options: ReferenceDocsOptions,
  defaults: { scope: string; title: string },
): Extension {
  const scope = options.scope ?? defaults.scope
  if (!scopePattern.test(scope))
    fail("Expected a document scope such as configuration.", "docs.config.ts", "scope")
  if (
    typeof options.source !== "string" ||
    options.source.startsWith("/") ||
    options.source.split("/").includes("..")
  )
    fail("Expected a project-relative source path.", "docs.config.ts", "source")
  if (kind === "environment") checkEnvironmentSource(options.source)
  // Both presets share one default definition, so a site can enable them together.
  const template = options.template ?? (sharedTemplate ??= referenceTemplate())
  const title = options.title ?? defaults.title
  const source = defineSource<ReferencePageData>({
    sourceId: kind + "-docs",
    implementationRevision: JSON.stringify([kind + "-docs", 1, scope, options.source]),
    async load(context) {
      const file = await context.read(options.source)
      let fields: ReferenceField[]
      if (/\.json$/i.test(options.source)) {
        let schema: unknown
        try {
          schema = JSON.parse(file.text)
        } catch {
          return fail("Expected valid JSON.", options.source)
        }
        fields = schemaFields(schema, options.source)
      } else fields = exampleFields(file.text)
      const data: ReferencePageData = {
        kind,
        title,
        ...(options.description && { description: options.description }),
        source: options.source,
        revision: file.revision,
        fields,
      }
      return {
        records: [
          {
            id: "index",
            title,
            source: options.source,
            data,
            document: {
              id: "index",
              scope,
              title,
              file: options.source,
              placementRoute: "/" + scope + "/",
              literal: true,
              sourceRevision: file.revision,
              ...(options.description && { description: options.description }),
              meta: {
                template: template.id,
                data,
                source: {
                  File: options.source,
                  Revision: "sha256:" + file.revision.replace(/^sha256:/, "").slice(0, 12),
                },
              },
            } satisfies PageInput,
          },
        ],
      }
    },
  })
  return defineExtension({
    id: "docs-sdk/" + kind + "-docs",
    version: "1",
    ...(options.instance && { instance: options.instance }),
    templates: [template as TemplateDefinition<unknown>],
    collections: [defineCollection({ id: scope, scope, from: source })],
  })
}

/** Publish a configuration reference from a JSON Schema: fields, nested properties, types, defaults and limits. */
export function configurationDocs(options: ReferenceDocsOptions): Extension {
  return referenceDocs("configuration", options, { scope: "configuration", title: "Configuration" })
}

/**
 * Publish environment variables from a `.env.example` file or a public JSON Schema. Real `.env` files and the
 * process environment are never read.
 */
export function environmentDocs(options: ReferenceDocsOptions): Extension {
  return referenceDocs("environment", options, {
    scope: "environment",
    title: "Environment variables",
  })
}
