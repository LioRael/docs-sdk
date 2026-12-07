import { createRequire } from "node:module"
import type { Expression } from "typescript"
import { DocsError, nav } from "@docs-sdk-dev/core"

const require = createRequire(import.meta.url)
const helperModules = new Set([
  "@docs-sdk-dev/site/config",
  "@docs-sdk-dev/node/config",
  "@docs-sdk-dev/core",
])

/** Read the captured declaration without executing a project or upstream module. */
function staticMetadata(text: string, source: string) {
  try {
    const ts = require("typescript") as typeof import("typescript")
    const filename = "_meta.ts"
    const options = { noLib: true, noResolve: true, types: [], target: ts.ScriptTarget.ESNext }
    const file = ts.createSourceFile(filename, text, options.target)
    const program = ts.createProgram([filename], options, {
      getSourceFile: (path) => (path === filename ? file : undefined),
      getDefaultLibFileName: () => "",
      writeFile() {},
      getCurrentDirectory: () => "",
      getCanonicalFileName: (path) => path,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      fileExists: (path) => path === filename,
      readFile: (path) => (path === filename ? text : undefined),
    })
    const issue = program.getSyntacticDiagnostics(file)[0]
    if (issue) throw Error(ts.flattenDiagnosticMessageText(issue.messageText, "\n"))

    const helpers = new Set(["defineMeta"])
    const navigation = new Set(["nav"])
    const bindings = new Set<string>()
    let entry: Expression | undefined
    for (const statement of file.statements) {
      if (ts.isImportDeclaration(statement)) {
        const { importClause, moduleSpecifier } = statement
        if (importClause?.isTypeOnly) continue
        const named = importClause?.namedBindings
        if (
          !ts.isStringLiteral(moduleSpecifier) ||
          !helperModules.has(moduleSpecifier.text) ||
          importClause?.name ||
          !named ||
          !ts.isNamedImports(named) ||
          !named.elements.length
        )
          throw Error("Folder metadata imports only the defineMeta and nav helpers.")
        for (const spec of named.elements) {
          if (spec.isTypeOnly) continue
          const imported = spec.propertyName ?? spec.name
          if (
            (imported.text !== "nav" && imported.text !== "defineMeta") ||
            bindings.has(spec.name.text)
          )
            throw Error("Folder metadata imports only the defineMeta and nav helpers.")
          bindings.add(spec.name.text)
          ;(imported.text === "nav" ? navigation : helpers).add(spec.name.text)
        }
      } else if (ts.isExportAssignment(statement) && !statement.isExportEquals && !entry) {
        entry = statement.expression
      } else if (
        !ts.isInterfaceDeclaration(statement) &&
        !ts.isTypeAliasDeclaration(statement) &&
        !ts.isEmptyStatement(statement)
      ) {
        throw Error("Expected a default metadata declaration.")
      }
    }

    function unwrap(expression: Expression): Expression {
      while (
        ts.isParenthesizedExpression(expression) ||
        ts.isAsExpression(expression) ||
        ts.isTypeAssertionExpression(expression) ||
        ts.isSatisfiesExpression(expression) ||
        ts.isNonNullExpression(expression)
      )
        expression = expression.expression
      return expression
    }

    function literal(expression: Expression): unknown {
      const expr = unwrap(expression)
      if (ts.isStringLiteral(expr)) return expr.text
      if (ts.isNumericLiteral(expr)) return Number(expr.text)
      if (expr.kind === ts.SyntaxKind.NullKeyword) return null
      if (expr.kind === ts.SyntaxKind.TrueKeyword) return true
      if (expr.kind === ts.SyntaxKind.FalseKeyword) return false
      if (
        ts.isCallExpression(expr) &&
        !expr.questionDotToken &&
        ts.isPropertyAccessExpression(expr.expression) &&
        !expr.expression.questionDotToken &&
        ts.isIdentifier(expr.expression.expression) &&
        navigation.has(expr.expression.expression.text)
      ) {
        const method = Object.entries(nav).find(
          ([name]) =>
            ts.isPropertyAccessExpression(expr.expression) && name === expr.expression.name.text,
        )?.[1]
        if (method) {
          const args = expr.arguments.map(literal)
          if (method === nav.auto) {
            const options = args[0]
            if (
              args.length > 1 ||
              (options !== undefined &&
                (options === null ||
                  typeof options !== "object" ||
                  Array.isArray(options) ||
                  Object.keys(options).some((key) => key !== "sort")))
            )
              throw Error("nav.auto accepts only a sort option.")
          }
          const result: unknown = Reflect.apply(method, nav, args)
          return result
        }
      }
      if (ts.isArrayLiteralExpression(expr)) return expr.elements.map(literal)
      if (ts.isObjectLiteralExpression(expr)) return fields(expr)
      throw Error("Expected a literal metadata value or a nav builder call.")
    }

    function fields(object: import("typescript").ObjectLiteralExpression) {
      const keys = new Set<string>()
      return Object.fromEntries(
        object.properties.map((property) => {
          if (!ts.isPropertyAssignment(property)) throw Error("Expected literal metadata fields.")
          const { name } = property
          if (!ts.isIdentifier(name) && !ts.isStringLiteral(name))
            throw Error("Expected a metadata field name.")
          if (keys.has(name.text)) throw Error("Duplicate metadata field " + name.text + ".")
          keys.add(name.text)
          return [name.text, literal(property.initializer)]
        }),
      )
    }

    let node = entry && unwrap(entry)
    if (
      node &&
      ts.isCallExpression(node) &&
      !node.questionDotToken &&
      ts.isIdentifier(node.expression) &&
      helpers.has(node.expression.text) &&
      node.arguments.length === 1
    )
      node = unwrap(node.arguments[0]!)
    if (!node || !ts.isObjectLiteralExpression(node))
      throw Error("Export a metadata object or defineMeta({...}).")
    return JSON.stringify(fields(node))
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
  if (!/(?:^|[/.])_?meta\.ts$/.test(path)) return { path, source, text: file.text }
  let json = declarations.get(file)
  if (json === undefined) {
    json = staticMetadata(file.text, source)
    declarations.set(file, json)
  }
  return { path: path.replace(/\.ts$/, ".json"), source, text: json }
}
