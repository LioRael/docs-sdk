import ts from "typescript"

export function valueSymbol(symbol: ts.Symbol, checker: ts.TypeChecker): ts.Symbol {
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
  const declaration = target.valueDeclaration
  if (declaration && ts.isShorthandPropertyAssignment(declaration))
    return checker.getShorthandAssignmentValueSymbol(declaration) ?? target
  if (
    declaration &&
    ts.isPropertyAssignment(declaration) &&
    ts.isIdentifier(declaration.initializer)
  ) {
    const implementation = checker.getSymbolAtLocation(declaration.initializer)
    if (implementation)
      return implementation.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(implementation)
        : implementation
  }
  return target
}

export function assignedComponents(declaration: ts.Declaration, checker: ts.TypeChecker) {
  if (
    !ts.isVariableDeclaration(declaration) ||
    !declaration.initializer ||
    !ts.isCallExpression(declaration.initializer)
  )
    return
  const call = declaration.initializer
  const fn = call.expression
  if (
    !ts.isPropertyAccessExpression(fn) ||
    fn.name.text !== "assign" ||
    !ts.isIdentifier(fn.expression) ||
    fn.expression.text !== "Object"
  )
    return
  const object = checker.getSymbolAtLocation(fn.expression)
  if (
    !object?.declarations?.some((node) =>
      /\/typescript\/lib\/lib\.[a-z0-9.]+\.d\.ts$/.test(node.getSourceFile().fileName),
    )
  )
    return
  return call
}

/** Follow public names, including a compound member, without executing an export. */
export function publicComponentSymbol(module: ts.Symbol, name: string, checker: ts.TypeChecker) {
  const [first, ...parts] = name.split(".")
  let symbol = checker.getExportsOfModule(module).find((item) => item.name === first)
  for (const part of parts) {
    if (!symbol) return
    const target: ts.Symbol = valueSymbol(symbol, checker)
    const declaration = target.valueDeclaration
    if (!declaration) return
    symbol = checker.getTypeOfSymbolAtLocation(target, declaration).getProperty(part)
  }
  return symbol && valueSymbol(symbol, checker)
}

export function publicComponentNames(module: ts.Symbol, checker: ts.TypeChecker) {
  const names = new Set<string>()
  for (const item of checker.getExportsOfModule(module)) {
    if (item.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) continue
    const symbol = valueSymbol(item, checker),
      declaration = symbol.valueDeclaration
    if (!declaration) continue
    names.add(item.name)
    if (
      ts.isSourceFile(declaration) ||
      ts.isModuleDeclaration(declaration) ||
      assignedComponents(declaration, checker)
    ) {
      for (const part of checker.getTypeOfSymbolAtLocation(symbol, declaration).getProperties())
        if (
          /^[A-Z]/.test(part.name) &&
          !part.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)
        )
          names.add(item.name + "." + part.name)
    }
  }
  return [...names].sort()
}
