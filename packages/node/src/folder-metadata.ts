import { createRequire } from "node:module"
import type { Expression } from "acorn"
import { DocsError } from "@docs-sdk-dev/core"

const require = createRequire(import.meta.url)

/** Read the captured declaration without executing a project or upstream module. */
function staticMetadata(text: string, source: string) {
  try {
    const { parse } = require("acorn") as typeof import("acorn")
    const { transformSync } = require("esbuild") as typeof import("esbuild")
    const code = transformSync(text, { loader: "ts", sourcefile: source }).code
    const statements = parse(code, { ecmaVersion: "latest", sourceType: "module" }).body
    const helpers = new Set(["defineMeta"])
    for (const statement of statements) {
      if (statement.type === "ImportDeclaration") {
        if (
          !["@docs-sdk-dev/site/config", "@docs-sdk-dev/cli/config", "@docs-sdk-dev/core"].includes(
            String(statement.source.value),
          ) ||
          !statement.specifiers.length
        )
          throw Error("Folder metadata imports only the defineMeta helper.")
        for (const spec of statement.specifiers) {
          if (
            spec.type !== "ImportSpecifier" ||
            spec.imported.type !== "Identifier" ||
            spec.imported.name !== "defineMeta"
          )
            throw Error("Folder metadata imports only the defineMeta helper.")
          helpers.add(spec.local.name)
        }
      } else if (statement.type !== "ExportDefaultDeclaration")
        throw Error("Expected a default metadata declaration.")
    }
    const entry = statements.find((statement) => statement.type === "ExportDefaultDeclaration")
    let node = entry?.declaration
    if (
      node?.type === "CallExpression" &&
      node.callee.type === "Identifier" &&
      helpers.has(node.callee.name) &&
      node.arguments.length === 1
    ) {
      const argument = node.arguments[0]!
      if (argument.type !== "SpreadElement") node = argument
    }
    function literal(expr: Expression): unknown {
      if (expr.type === "Literal" && typeof expr.value === "string") return expr.value
      if (expr.type === "ArrayExpression")
        return expr.elements.map((item) => {
          if (!item || item.type === "SpreadElement") throw Error("Expected literal page names.")
          return literal(item)
        })
      if (expr.type === "ObjectExpression")
        return Object.fromEntries(
          expr.properties.map((prop) => {
            if (prop.type !== "Property" || prop.computed || prop.method || prop.kind !== "init")
              throw Error("Expected literal metadata fields.")
            const key =
              prop.key.type === "Identifier"
                ? prop.key.name
                : prop.key.type === "Literal"
                  ? prop.key.value
                  : undefined
            if (typeof key !== "string") throw Error("Expected a metadata field name.")
            return [key, literal(prop.value)]
          }),
        )
      throw Error("Expected literal folder titles and page names.")
    }
    if (node?.type !== "ObjectExpression")
      throw Error("Export a metadata object or defineMeta({...}).")
    return JSON.stringify(literal(node))
  } catch (error) {
    throw new DocsError(
      "DOCS_PAGE_INVALID",
      error instanceof Error ? error.message : String(error),
      { source },
    )
  }
}

const declarations = new WeakMap<{ text: string }, string>()
export function folderInput(path: string, file: { text: string }, source = path) {
  if (!/(?:^|\/)meta\.ts$/.test(path)) return { path, source, text: file.text }
  let json = declarations.get(file)
  if (json === undefined) {
    json = staticMetadata(file.text, source)
    declarations.set(file, json)
  }
  return { path: path.replace(/\.ts$/, ".json"), source, text: json }
}
