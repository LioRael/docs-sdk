import ts from "typescript"
import type { AutopilotCodeChange, AutopilotParameter } from "./autopilot.js"

/** Offer a literal supplement only for a single, otherwise identical signature. */
export function addedOptionalParameter(
  change: AutopilotCodeChange,
): AutopilotParameter | undefined {
  if (change.kind !== "declaration" || !change.before || !change.after) return
  const file = ts.createSourceFile("change.ts", change.after, ts.ScriptTarget.Latest, true)
  const next = file.statements[0]
  if (
    file.statements.length !== 1 ||
    !next ||
    !ts.isFunctionDeclaration(next) ||
    next.name?.text !== change.name ||
    next.getText(file) !== change.after ||
    next.parameters.some((param) => param.name.getText(file) === "this")
  )
    return
  const added = next.parameters.at(-1)
  if (!added || !ts.isIdentifier(added.name) || (!added.questionToken && !added.initializer)) return
  const prior = ts.factory.updateFunctionDeclaration(
    next,
    next.modifiers,
    next.asteriskToken,
    next.name,
    next.typeParameters,
    next.parameters.slice(0, -1),
    next.type,
    undefined,
  )
  const printer = ts.createPrinter({ removeComments: true })
  if (printer.printNode(ts.EmitHint.Unspecified, prior, file) !== change.before) return
  const initial = added.initializer?.getText(file)
  return {
    name: added.name.text,
    declaration: added.getText(file),
    position: next.parameters.length,
    ...(initial &&
      /^(?:\[\]|\{\}|true|false|null|\d+(?:\.\d+)?|""|'')$/.test(initial) && { initial }),
  }
}

/** Do not treat an import as another use or guess arity by splitting on commas. */
export function exampleReferences(source: string, language: string) {
  const file = ts.createSourceFile("example." + language, source, ts.ScriptTarget.Latest, true)
  const imports: [number, number][] = []
  const calls = new Map<number, number>()
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node)) {
      imports.push([node.getStart(file), node.end])
      return
    }
    if (ts.isCallExpression(node) && !node.arguments.some(ts.isSpreadElement)) {
      const callee = node.expression
      if (ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee))
        calls.set(
          (ts.isIdentifier(callee) ? callee : callee.name).getStart(file),
          node.arguments.length,
        )
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return { imports, calls }
}

/**
 * File-local evidence for maintenance reviews, including files outside a project.
 * Don't resolve imports, evaluate code, or infer a package's public entry points.
 */
export function declarationFacts(path: string, source: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  const facts = new Map<string, { value: string; line: number }>()
  const printer = ts.createPrinter({ removeComments: true })
  const print = (node: ts.Node) => printer.printNode(ts.EmitHint.Unspecified, node, file)
  function add(name: string, node: ts.Node, value: string) {
    const tags = ts.getJSDocTags(node)
    if (tags.some((tag) => tag.tagName.text === "internal")) return
    const notes = tags.filter((tag) =>
      ["deprecated", "default", "defaultValue"].includes(tag.tagName.text),
    )
    if (notes.length) value = [value, ...notes.map((tag) => tag.getText(file))].join(" ")
    const previous = facts.get(name)
    facts.set(name, {
      value: previous ? previous.value + "\n" + value : value,
      line: previous?.line ?? file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
    })
  }
  for (const stmt of file.statements) {
    if (ts.isExportDeclaration(stmt)) {
      if (stmt.exportClause && ts.isNamedExports(stmt.exportClause))
        for (const item of stmt.exportClause.elements)
          add(
            item.name.text,
            item,
            print(item) + (stmt.moduleSpecifier ? " from " + print(stmt.moduleSpecifier) : ""),
          )
      else if (stmt.exportClause && ts.isNamespaceExport(stmt.exportClause))
        add(stmt.exportClause.name.text, stmt, print(stmt))
      continue
    }
    if (
      !ts.canHaveModifiers(stmt) ||
      !ts.getModifiers(stmt)?.some((token) => token.kind === ts.SyntaxKind.ExportKeyword)
    )
      continue
    if (ts.getJSDocTags(stmt).some((tag) => tag.tagName.text === "internal")) continue
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      add(
        stmt.name.text,
        stmt,
        print(
          ts.factory.updateFunctionDeclaration(
            stmt,
            stmt.modifiers,
            stmt.asteriskToken,
            stmt.name,
            stmt.typeParameters,
            stmt.parameters,
            stmt.type,
            undefined,
          ),
        ),
      )
    } else if (ts.isVariableStatement(stmt)) {
      for (const item of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(item.name)) continue
        const init = item.initializer
        // Keep the callable shape, not its implementation.
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          add(
            item.name.text,
            item,
            print(
              ts.factory.createFunctionTypeNode(
                init.typeParameters,
                init.parameters,
                init.type ?? ts.factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword),
              ),
            ),
          )
        } else add(item.name.text, item, item.type ? print(item.type) : "unknown")
      }
    } else if (ts.isClassDeclaration(stmt) && stmt.name) {
      add(
        stmt.name.text,
        stmt,
        print(
          ts.factory.updateClassDeclaration(
            stmt,
            stmt.modifiers,
            stmt.name,
            stmt.typeParameters,
            stmt.heritageClauses,
            [],
          ),
        ),
      )
      for (const member of stmt.members) {
        if (
          ts.canHaveModifiers(member) &&
          ts
            .getModifiers(member)
            ?.some(
              (modifier) =>
                modifier.kind === ts.SyntaxKind.PrivateKeyword ||
                modifier.kind === ts.SyntaxKind.ProtectedKeyword,
            )
        )
          continue
        if (ts.isConstructorDeclaration(member)) {
          add(
            stmt.name.text + ".constructor",
            member,
            print(
              ts.factory.updateConstructorDeclaration(
                member,
                member.modifiers,
                member.parameters,
                undefined,
              ),
            ),
          )
          continue
        }
        const name = member.name
        if (!name || !(ts.isIdentifier(name) || ts.isStringLiteral(name))) continue
        const key = stmt.name.text + "." + name.text
        if (ts.isMethodDeclaration(member)) {
          add(
            key,
            member,
            print(
              ts.factory.updateMethodDeclaration(
                member,
                member.modifiers,
                member.asteriskToken,
                name,
                member.questionToken,
                member.typeParameters,
                member.parameters,
                member.type,
                undefined,
              ),
            ),
          )
        } else if (ts.isPropertyDeclaration(member)) {
          add(
            key,
            member,
            print(
              ts.factory.updatePropertyDeclaration(
                member,
                member.modifiers,
                name,
                member.questionToken,
                member.type,
                undefined,
              ),
            ),
          )
        }
      }
    } else if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt)) {
      const members = ts.isInterfaceDeclaration(stmt)
        ? stmt.members
        : ts.isTypeLiteralNode(stmt.type)
          ? stmt.type.members
          : undefined
      if (!members) {
        add(stmt.name.text, stmt, print(stmt))
        continue
      }
      const header = ts.isInterfaceDeclaration(stmt)
        ? print(
            ts.factory.updateInterfaceDeclaration(
              stmt,
              stmt.modifiers,
              stmt.name,
              stmt.typeParameters,
              stmt.heritageClauses,
              [],
            ),
          )
        : print(
            ts.factory.updateTypeAliasDeclaration(
              stmt,
              stmt.modifiers,
              stmt.name,
              stmt.typeParameters,
              ts.factory.createTypeLiteralNode([]),
            ),
          )
      add(stmt.name.text, stmt, header)
      for (const member of members) {
        const name = member.name
        if (!name || !(ts.isIdentifier(name) || ts.isStringLiteral(name))) continue
        add(stmt.name.text + "." + name.text, member, print(member))
      }
    } else if (ts.isEnumDeclaration(stmt)) add(stmt.name.text, stmt, print(stmt))
  }
  return facts
}
