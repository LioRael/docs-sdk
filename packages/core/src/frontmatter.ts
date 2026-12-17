import { DocsError } from "./model.js"
import { contentPageFields, parsePageFrontmatter, type AuthoredPageData } from "./pages.js"
import { remainingPageFields } from "./metadata-authoring.js"

/**
 * The Standard Schema interface (standardschema.dev) that Zod, Valibot, ArkType and others implement. Docs SDK depends
 * on the interface only, so a project brings the validation library it already uses.
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly "~standard": {
    readonly version: 1
    readonly vendor: string
    readonly validate: (
      value: unknown,
    ) => StandardSchemaV1.Result<Output> | Promise<StandardSchemaV1.Result<Output>>
    readonly types?: { readonly input: Input; readonly output: Output }
    readonly jsonSchema?: {
      readonly input: (options: { target: "draft-2020-12" }) => Record<string, unknown>
      readonly output: (options: { target: "draft-2020-12" }) => Record<string, unknown>
    }
  }
}
export declare namespace StandardSchemaV1 {
  type Result<Output> =
    { readonly value: Output; readonly issues?: undefined } | { readonly issues: readonly Issue[] }
  interface Issue {
    readonly message: string
    readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[]
  }
}

/** The page a schema is chosen for, so a project can give each section its own fields. */
export interface FrontmatterTarget {
  scope: string
  id: string
  dimensions: Readonly<Record<string, string>>
  file: string
}
export type FrontmatterSchema =
  | StandardSchemaV1<unknown, Record<string, unknown>>
  | ((page: FrontmatterTarget) => StandardSchemaV1<unknown, Record<string, unknown>> | undefined)

const key = (segment: PropertyKey | { key: PropertyKey }) =>
  typeof segment === "object" ? segment.key : segment

/**
 * Validate a page's whole frontmatter and return its `meta`: the validated fields Docs SDK does not read itself, so
 * defaults and transforms apply. Fields Docs SDK reads (title, description, order, …) keep their own checks and values;
 * a schema may still require or constrain them. Issues fail with `DOCS_PAGE_INVALID`, naming the field and its line.
 */
export async function validateFrontmatter(
  schema: FrontmatterSchema,
  page: FrontmatterTarget,
  text: string,
  authored?: AuthoredPageData,
  json = page.file.endsWith(".doc.json"),
  resolvedFields?: Readonly<Record<string, unknown>>,
  pageDefaults?: Readonly<Record<string, unknown>>,
) {
  const selected = typeof schema === "function" ? schema(page) : schema
  if (selected === undefined) return undefined
  if (typeof selected?.["~standard"]?.validate !== "function")
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      "frontmatter is a Standard Schema, such as a Zod or Valibot object, or a function returning one.",
      { field: "frontmatter" },
    )
  const { values, line } = authored
    ? { values: authored.fields, line: authored.line ?? (() => 1) }
    : json
      ? { values: contentPageFields(text, page.file), line: () => 1 }
      : parsePageFrontmatter(text.split("\n"), page.file)
  const input =
    resolvedFields || pageDefaults
      ? Object.fromEntries(
          Object.entries({ ...pageDefaults, ...values, ...resolvedFields }).filter(
            ([, value]) => value !== undefined,
          ),
        )
      : values
  const result = await selected["~standard"].validate(input)
  if (result.issues) {
    const [first] = result.issues
    const describe = (issue: StandardSchemaV1.Issue) => {
      const path = (issue.path ?? []).map(key).map(String)
      return path.length ? `${path.join(".")}: ${issue.message}` : issue.message
    }
    const field = first?.path?.length ? String(key(first.path[0]!)) : undefined
    throw new DocsError(
      "DOCS_PAGE_INVALID",
      `Frontmatter does not match the project's schema: ${result.issues.map(describe).join("; ")}.`,
      { source: page.file, ...(field && { field }), line: (field && line(field)) || 1 },
    )
  }
  const value = result.value
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new DocsError(
      "DOCS_PROJECT_INVALID",
      "A frontmatter schema returns an object of fields.",
      { source: page.file, field: "frontmatter" },
    )
  return remainingPageFields(value)
}
