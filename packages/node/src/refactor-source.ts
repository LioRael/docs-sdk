import ts from "typescript"
import { DocsError, pageBodyOffset, parsePageFrontmatter } from "@docs-sdk-dev/core"
import { posix } from "node:path"

export interface SourceEdit {
  start: number
  end: number
  text: string
}

type Location = { file: string; text: string }
type Literal = {
  value: string
  start: number
  end: number
  path: readonly (string | number)[]
  owner?: string
  property?: true
}
type ModuleImport = { value: string; start: number; end: number }

function named(node: ts.PropertyName) {
  return ts.isIdentifier(node) || ts.isStringLiteral(node) ? node.text : undefined
}

function constructorName(expression: ts.Expression) {
  if (ts.isIdentifier(expression)) return expression.text
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text
}

function structural(expression: ts.Expression): ts.Expression {
  if (
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isParenthesizedExpression(expression)
  )
    return structural(expression.expression)
  if (
    ts.isCallExpression(expression) &&
    constructorName(expression.expression) === "defineMeta" &&
    expression.arguments[0]
  )
    return structural(expression.arguments[0])
  return expression
}

function sourceFile({ file, text }: Location) {
  return file.endsWith(".json")
    ? ts.parseJsonText(file, text)
    : ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
}

export function stringLiteralEdit(site: Pick<Literal, "start" | "end">, value: string): SourceEdit {
  return { start: site.start, end: site.end, text: JSON.stringify(value) }
}

export function readSourceLiterals(location: Location) {
  const file = sourceFile(location)
  const literals: Literal[] = []
  const imports: ModuleImport[] = []
  const names = new Map<string, string>()
  const namespaces = new Set<string>()
  for (const statement of file.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !/^@docs-sdk-dev\/(?:core|reader|site|node|typescript|openapi)(?:\/|$)/.test(
        statement.moduleSpecifier.text,
      )
    )
      continue
    const bindings = statement.importClause?.namedBindings
    if (bindings && ts.isNamedImports(bindings))
      for (const item of bindings.elements)
        names.set(item.name.text, (item.propertyName ?? item.name).text)
    else if (bindings && ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text)
  }
  function callOwner(expression: ts.Expression) {
    if (ts.isIdentifier(expression)) return names.get(expression.text)
    if (
      ts.isPropertyAccessExpression(expression) &&
      ts.isIdentifier(expression.expression) &&
      namespaces.has(expression.expression.text)
    )
      return expression.name.text
  }
  function visit(node: ts.Node, path: (string | number)[] = [], owner?: string) {
    const entry = (literal: ts.StringLiteralLike) => ({
      value: literal.text,
      start: literal.getStart(file),
      end: literal.getEnd(),
    })
    if (ts.isStringLiteralLike(node)) {
      literals.push({ ...entry(node), path, owner })
      return
    }
    if (ts.isPropertyAssignment(node)) {
      const key = named(node.name)
      if (key !== undefined) {
        const property = [...path, key]
        if (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
          literals.push({
            value: key,
            path: property,
            owner,
            start: node.name.getStart(file),
            end: node.name.getEnd(),
            property: true,
          })
        visit(node.initializer, property, owner)
      }
      return
    }
    if (ts.isObjectLiteralExpression(node)) {
      node.properties.forEach((child) => visit(child, path, owner))
      return
    }
    if (ts.isArrayLiteralExpression(node)) {
      node.elements.forEach((element, index) => visit(element, [...path, index], owner))
      return
    }
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))
        imports.push(entry(node.moduleSpecifier))
      return
    }
    if (ts.isCallExpression(node)) {
      const name = constructorName(node.expression)
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword || name === "require") {
        const argument = node.arguments[0]
        if (argument && ts.isStringLiteral(argument)) imports.push(entry(argument))
      }
      node.arguments.forEach((argument, index) =>
        visit(argument, [index], callOwner(node.expression)),
      )
      return
    }
    if (ts.isVariableDeclaration(node)) {
      if (node.initializer && ts.isIdentifier(node.name))
        visit(node.initializer, path, node.name.text)
      return
    }
    ts.forEachChild(node, (child) => visit(child, path, owner))
  }
  visit(file)
  return { literals, imports }
}

function literalObjectEdits(
  file: ts.SourceFile,
  object: ts.ObjectLiteralExpression,
  fields: Readonly<Record<string, string>>,
) {
  const edits: SourceEdit[] = []
  const additions: string[] = []
  if (
    object.properties.some(
      (item) => !("name" in item) || !item.name || named(item.name) === undefined,
    )
  )
    throw new DocsError(
      "DOCS_REFACTOR_DYNAMIC",
      "Review spread or computed metadata before moving this document.",
      { source: file.fileName },
    )
  for (const [key, value] of Object.entries(fields)) {
    const property = object.properties.find(
      (item) => "name" in item && item.name && named(item.name) === key,
    )
    if (!property) additions.push(JSON.stringify(key) + ": " + JSON.stringify(value))
    else if (ts.isPropertyAssignment(property) && ts.isStringLiteralLike(property.initializer)) {
      if (property.initializer.text !== value)
        edits.push({
          start: property.initializer.getStart(file),
          end: property.initializer.getEnd(),
          text: JSON.stringify(value),
        })
    } else
      throw new DocsError("DOCS_REFACTOR_DYNAMIC", "Expected this field to be a literal.", {
        source: file.fileName,
        field: key,
      })
  }
  if (additions.length) {
    const offset = object.getStart(file) + 1
    edits.push({
      start: offset,
      end: offset,
      text: "\n  " + additions.join(",\n  ") + (object.properties.length ? "," : "") + "\n",
    })
  }
  return edits
}

export function writeDocumentFields(
  location: Location,
  fields: Readonly<Record<string, string>>,
): SourceEdit[] {
  const { file, text } = location
  if (/\.mdx?$/.test(file)) {
    const lines = text.split("\n")
    const metadata = parsePageFrontmatter(lines, file)
    const eol = text.includes("\r\n") ? "\r\n" : "\n"
    const candidate = metadata.withFields(fields).replaceAll("\n", eol) + eol
    return [{ start: 0, end: pageBodyOffset(text, file), text: candidate }]
  }
  const parsed = sourceFile(location)
  if (/\.json$/.test(file)) {
    const rule = parsed.statements[0]
    if (rule && ts.isExpressionStatement(rule) && ts.isObjectLiteralExpression(rule.expression))
      return literalObjectEdits(parsed, rule.expression, fields)
  } else {
    const declarations = parsed.statements.flatMap((statement) =>
      ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.filter(
            (declaration) => ts.isIdentifier(declaration.name) && declaration.name.text === "meta",
          )
        : [],
    )
    if (
      !declarations.length &&
      !parsed.statements.some(
        (statement) =>
          ts.isExportDeclaration(statement) &&
          (!statement.exportClause ||
            !ts.isNamedExports(statement.exportClause) ||
            statement.exportClause.elements.some((element) => element.name.text === "meta")),
      )
    )
      return [
        {
          start: text.length,
          end: text.length,
          text: "\nexport const meta = " + JSON.stringify(fields, null, 2) + "\n",
        },
      ]
    const initializer = declarations[0]?.initializer && structural(declarations[0].initializer)
    if (declarations.length === 1 && initializer && ts.isObjectLiteralExpression(initializer))
      return literalObjectEdits(parsed, initializer, fields)
  }
  throw new DocsError(
    "DOCS_REFACTOR_DYNAMIC",
    "Export literal metadata before moving this document.",
    { source: file },
  )
}

function localImport(file: string, specifier: string, files: ReadonlySet<string>) {
  const path = posix.normalize(posix.join(posix.dirname(file), specifier))
  const choices = [
    path,
    ...[".ts", ".tsx", ".js", ".jsx", ".json"].map((extension) => path + extension),
    ...[".ts", ".tsx", ".mts", ".cts"].map((extension) => path.replace(/\.[cm]?jsx?$/, extension)),
    ...[".ts", ".tsx", ".js", ".jsx"].map((extension) => posix.join(path, "index" + extension)),
  ]
  return choices.find((candidate) => files.has(candidate))
}

export function moduleImportEdits(
  location: Location,
  imports: readonly ModuleImport[],
  files: ReadonlySet<string>,
  moves: ReadonlyMap<string, string>,
) {
  const edits: SourceEdit[] = []
  const destination = moves.get(location.file) ?? location.file
  for (const item of imports) {
    if (!/^\.{1,2}\//.test(item.value)) continue
    const [specifier, suffix] = /^([^?#]*)(.*)$/.exec(item.value)!.slice(1) as [string, string]
    const from = localImport(location.file, specifier, files)
    if (!from) continue
    const target = moves.get(from) ?? from
    if (destination === location.file && target === from) continue
    // Keep a relative import and retain the project's authored .js spelling for TypeScript modules.
    const extension = posix.extname(specifier)
    let next = posix.relative(posix.dirname(destination), target)
    if (!extension) next = next.slice(0, -posix.extname(next).length)
    else if (extension !== posix.extname(target) && /\.[cm]?tsx?$/.test(target))
      next = next.slice(0, -posix.extname(target).length) + extension
    if (!next.startsWith(".")) next = "./" + next
    if (next !== specifier) edits.push(stringLiteralEdit(item, next + suffix))
  }
  return edits
}

/** Change a static navigation anchor without touching auto entries, file comments or defaults. */
export function navigationAnchorEdits(location: Location, from: string, to?: string): SourceEdit[] {
  const file = sourceFile(location)
  const expression = file.statements.flatMap((statement) =>
    ts.isExportAssignment(statement) || ts.isExpressionStatement(statement)
      ? [structural(statement.expression)]
      : [],
  )[0]
  if (!expression || !ts.isObjectLiteralExpression(expression))
    throw new DocsError(
      "DOCS_REFACTOR_DYNAMIC",
      "Review navigation declared through a variable or computed export.",
      { source: location.file },
    )
  const pages = expression.properties.find(
    (property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) && named(property.name) === "pages",
  )
  if (!pages) return []
  if (!ts.isArrayLiteralExpression(pages.initializer))
    throw new DocsError("DOCS_REFACTOR_DYNAMIC", "Review the computed navigation list.", {
      source: location.file,
    })
  const { elements } = pages.initializer
  const index = elements.findIndex(
    (element) => ts.isStringLiteralLike(element) && element.text === from,
  )
  if (index === -1) return []
  const entry = elements[index]!
  const value = { start: entry.getStart(file), end: entry.getEnd() }
  if (to && !elements.some((element) => ts.isStringLiteralLike(element) && element.text === to))
    return [stringLiteralEdit(value, to)]
  const comma = (start: number, end: number) => {
    const scanner = ts.createScanner(
      ts.ScriptTarget.Latest,
      true,
      ts.LanguageVariant.Standard,
      location.text.slice(start, end),
    )
    if (scanner.scan() === ts.SyntaxKind.CommaToken) {
      const offset = start + scanner.getTokenStart()
      return { start: offset, end: offset + 1, text: "" }
    }
  }
  const delimiter =
    comma(value.end, elements[index + 1]?.getStart(file) ?? pages.initializer.getEnd() - 1) ??
    (index > 0 ? comma(elements[index - 1]!.getEnd(), value.start) : undefined)
  return [{ ...value, text: "" }, ...(delimiter ? [delimiter] : [])]
}
