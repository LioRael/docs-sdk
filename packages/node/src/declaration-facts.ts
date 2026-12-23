import ts from "typescript"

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
