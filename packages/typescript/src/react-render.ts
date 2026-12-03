import ts from "typescript"

/** Recognize React by its import binding, even if the project did not capture React's declarations. */
export function reactRender(declaration: ts.Declaration, checker: ts.TypeChecker) {
  if (!ts.isVariableDeclaration(declaration) || !declaration.initializer) return
  function unwrap(
    value: ts.Expression,
  ): { render: ts.ArrowFunction | ts.FunctionExpression; props?: ts.TypeNode } | undefined {
    if (!ts.isCallExpression(value)) return
    const target = value.expression
    const member = ts.isPropertyAccessExpression(target)
    const binding = checker.getSymbolAtLocation(member ? target.expression : target)
      ?.declarations?.[0]
    if (!binding) return
    const owner = ts.findAncestor(binding, ts.isImportDeclaration)
    if (
      !owner ||
      !ts.isStringLiteral(owner.moduleSpecifier) ||
      owner.moduleSpecifier.text !== "react"
    )
      return
    let name: string
    if (member && (ts.isNamespaceImport(binding) || ts.isImportClause(binding)))
      name = target.name.text
    else if (!member && ts.isImportSpecifier(binding))
      name = (binding.propertyName ?? binding.name).text
    else return
    if (name !== "forwardRef" && name !== "memo") return
    const render = value.arguments[0]
    if (!render) return
    if (name === "memo" && ts.isCallExpression(render)) return unwrap(render)
    if (!ts.isArrowFunction(render) && !ts.isFunctionExpression(render)) return
    return {
      render,
      props: render.parameters[0]?.type ?? value.typeArguments?.[name === "forwardRef" ? 1 : 0],
    }
  }
  return unwrap(declaration.initializer)
}
