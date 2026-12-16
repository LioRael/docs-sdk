import { parse, type Node, type Expression } from "acorn"
import type { MigrationDiagnostic } from "./migrate.js"

const segment = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
const safeScope = (s: unknown): s is string =>
  typeof s === "string" && s.split("/").every((p) => segment.test(p))
interface LegacyEntry {
  id: string
  title: string
  data: unknown
  slug?: string
  description?: string
  dimensions?: Record<string, string>
}
interface LegacyCollection {
  id: string
  scope: string
  entries: LegacyEntry[]
  field?: string[]
  literal?: string
}

function fields(node: Expression) {
  if (node.type !== "ObjectExpression") throw Error("Expected an inline object.")
  const result = new Map<string, Expression>()
  for (const item of node.properties) {
    if (item.type !== "Property" || item.computed || item.kind !== "init")
      throw Error("Review computed properties, spreads and accessors manually.")
    const key =
      item.key.type === "Identifier"
        ? item.key.name
        : item.key.type === "Literal"
          ? item.key.value
          : undefined
    if (typeof key !== "string" || result.has(key) || key === "__proto__")
      throw Error("Expected distinct literal property names.")
    result.set(key, item.value as Expression)
  }
  return result
}
function literal(n: Expression): unknown {
  if (
    n.type === "Literal" &&
    (n.value === null || ["string", "boolean", "number"].includes(typeof n.value))
  )
    return n.value
  if (n.type === "ArrayExpression")
    return n.elements.map((item) => {
      if (!item || item.type === "SpreadElement") throw Error("Review sparse or computed arrays.")
      return literal(item)
    })
  return Object.fromEntries([...fields(n)].map(([key, value]) => [key, literal(value)]))
}
function arrow(node: Expression | undefined) {
  if (!node || node.type !== "ArrowFunctionExpression" || node.body.type === "BlockStatement")
    throw Error("Port the loader or template function to a Source or named template section.")
  return node
}
function collection(node: Expression, declarations: Map<string, string>): LegacyCollection {
  if (
    node.type !== "CallExpression" ||
    node.callee.type !== "Identifier" ||
    declarations.get(node.callee.name) !== "defineCollection" ||
    node.arguments.length !== 1 ||
    node.arguments[0]!.type === "SpreadElement"
  )
    throw Error("Review the imported collection and port its producer.")
  const f = fields(node.arguments[0]!)
  for (const k of f.keys())
    if (!["id", "scope", "load", "template"].includes(k))
      throw Error(
        "Port collection field " + k + " and its ownership before migrating this collection.",
      )
  const id = f.has("id") && literal(f.get("id")!),
    scope = f.has("scope") && literal(f.get("scope")!)
  if (typeof id !== "string" || !segment.test(id) || !safeScope(scope))
    throw Error("Provide literal collection ID and scope.")
  const load = arrow(f.get("load"))
  if (load.params.length)
    throw Error("Port loader host reads to a Source with tracked dependencies.")
  const entries = literal(load.body as Expression)
  if (!Array.isArray(entries)) throw Error("Expected a literal entry array.")
  const template = arrow(f.get("template"))
  let expr = template.body as Expression
  const path: string[] = []
  while (
    expr.type === "MemberExpression" &&
    !expr.computed &&
    !expr.optional &&
    expr.property.type === "Identifier"
  ) {
    path.unshift(expr.property.name)
    expr = expr.object as Expression
  }
  if (template.async) throw Error("Review asynchronous legacy template behavior.")
  const text =
    !path.length && expr.type === "Literal" && typeof expr.value === "string"
      ? expr.value
      : undefined
  if (
    text === undefined &&
    !(
      template.params.length === 1 &&
      template.params[0]!.type === "Identifier" &&
      expr.type === "Identifier" &&
      template.params[0]!.name === expr.name &&
      path.shift() === "data"
    )
  )
    throw Error(
      "Port template rendering to a named Markdown section. Only string literals or entry.data fields can be translated losslessly.",
    )
  for (const row of entries as unknown[]) {
    if (
      !isRecord(row) ||
      !Object.keys(row).every((k) =>
        ["id", "title", "data", "slug", "dimensions", "description"].includes(k),
      ) ||
      typeof row.id !== "string" ||
      !segment.test(row.id) ||
      typeof row.title !== "string" ||
      !row.title.trim() ||
      !Object.hasOwn(row, "data") ||
      (row.slug !== undefined && (typeof row.slug !== "string" || !segment.test(row.slug))) ||
      (row.description !== undefined &&
        (typeof row.description !== "string" || !row.description.trim())) ||
      (row.dimensions !== undefined &&
        (!row.dimensions ||
          typeof row.dimensions !== "object" ||
          Array.isArray(row.dimensions) ||
          !Object.entries(row.dimensions).every(
            ([k, v]) =>
              segment.test(k) &&
              typeof v === "string" &&
              /^[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*$/.test(v),
          )))
    )
      throw Error(
        "Review entry fields, ordering, ownership, replacement, or preview behavior before converting this collection.",
      )
    let value = row.data
    for (const k of path)
      value =
        value && typeof value === "object" && Object.hasOwn(value, k)
          ? (value as Record<string, unknown>)[k]
          : undefined
    if (text === undefined && typeof value !== "string")
      throw Error("The shared template must return Markdown text for every entry.")
  }
  return {
    id,
    scope,
    entries: entries as LegacyEntry[],
    ...(text !== undefined ? { literal: text } : { field: path }),
  }
}

/** Inspect declarations without importing or invoking the upstream project. */
export function reviewLensoConfig(
  text: string,
  source: string,
  diagnostics: MigrationDiagnostic[],
) {
  let title = "Documentation",
    dimensions = ["version", "locale"]
  const collections: LegacyCollection[] = []
  const report = (message: string, node?: Node) =>
    diagnostics.push({
      source,
      line: node?.loc?.start.line ?? 1,
      code: "MIGRATE_LENSO_CONFIG",
      severity: "warning",
      message,
    })
  try {
    const ast = parse(text, { ecmaVersion: "latest", sourceType: "module", locations: true })
    const names = new Map<string, string>()
    const constants = new Map<string, Expression>()
    for (const item of ast.body) {
      if (
        item.type === "ImportDeclaration" &&
        ["lenso-docs/config", "lenso-docs/collections"].includes(String(item.source.value))
      )
        for (const spec of item.specifiers)
          if (spec.type === "ImportSpecifier" && spec.imported.type === "Identifier")
            names.set(spec.local.name, spec.imported.name)
      if (item.type === "VariableDeclaration" && item.kind === "const")
        for (const d of item.declarations)
          if (d.id.type === "Identifier" && d.init) constants.set(d.id.name, d.init)
    }
    const def = ast.body.find((n) => n.type === "ExportDefaultDeclaration")
    if (!def || def.type !== "ExportDefaultDeclaration")
      throw Error("Review the missing default configuration.")
    let body = def.declaration as Expression
    if (
      body.type === "CallExpression" &&
      body.callee.type === "Identifier" &&
      names.get(body.callee.name) === "defineConfig" &&
      body.arguments.length === 1
    )
      body = body.arguments[0] as Expression
    for (const [key, value] of fields(body)) {
      try {
        if (key === "title" && value.type === "Literal" && typeof value.value === "string")
          title = value.value
        else if (key === "dimensions") {
          const list = literal(value)
          if (!Array.isArray(list) || !list.every((v) => typeof v === "string" && segment.test(v)))
            throw Error("Review dynamic dimension definitions.")
          dimensions = list as string[]
        } else if (key === "collections" && value.type === "ArrayExpression") {
          for (const n of value.elements)
            if (n) {
              const c = n.type === "Identifier" ? (constants.get(n.name) ?? n) : n
              try {
                collections.push(collection(c as Expression, names))
              } catch (error) {
                report(String((error as Error).message), c)
              }
            }
        } else if (key === "plugins" || key === "scopes") {
          report(
            "Port " + key + " using explicit Source, Extension and site navigation declarations.",
            value,
          )
          const walk = (node: Node) => {
            const n = node as Expression
            if (n.type === "CallExpression" && n.callee.type === "Identifier") {
              let advice =
                "Review " + n.callee.name + " and its declared source or runtime behavior."
              if (n.callee.name === "openapi" && n.arguments[0]?.type === "ObjectExpression") {
                const location = fields(n.arguments[0]).get("source")
                if (location?.type === "Literal" && typeof location.value === "string")
                  advice =
                    "Port openapi " +
                    location.value +
                    " with @docs-sdk-dev/openapi. Compare the resolved operation IDs, schema files and legacy URLs before enabling API pages."
              }
              report(advice, n)
            }
            for (const member of Object.values(node)) {
              const children = Array.isArray(member) ? member : [member]
              for (const child of children)
                if (child && typeof child === "object" && "type" in child) walk(child as Node)
            }
          }
          if (value.type === "ArrayExpression")
            for (const node of value.elements)
              if (node?.type === "Identifier")
                report("Review imported plugin " + node.name + " and its collections.", node)
          walk(value)
        } else
          report("Review legacy " + key + " before enabling the corresponding SDK feature.", value)
      } catch (error) {
        report((error as Error).message, value)
      }
    }
  } catch (error) {
    const err = error as Error & { loc?: { line: number } }
    diagnostics.push({
      source,
      line: err.loc?.line ?? 1,
      code: "MIGRATE_LENSO_CONFIG",
      severity: "warning",
      message: "Review the upstream config manually. " + err.message,
    })
  }
  return { title, dimensions, collections }
}
