import ts from "typescript"

/** Normalize compiler-dependent type ordering while preserving overloads and member contracts. */
export function printDeclaration(
  node: ts.Node,
  { removeComments = false, sortProperties = false } = {},
): string {
  const printer = ts.createPrinter({ removeComments, newLine: ts.NewLineKind.LineFeed })
  const source = node.getSourceFile()
  const printNode = (value: ts.Node) => printer.printNode(ts.EmitHint.Unspecified, value, source)
  const compare = (left: ts.Node, right: ts.Node) => {
    const a = printNode(left)
    const b = printNode(right)
    return a < b ? -1 : a > b ? 1 : 0
  }
  // Incremental TypeScript emit can reorder union members and inferred object fields.
  // Preserve overload order and snapshot every name, modifier, property and type.
  const result = ts.transform(node, [
    (context) => (root) => {
      function visit(value: ts.Node): ts.Node {
        const visited = ts.visitEachChild(value, visit, context)
        if (ts.isUnionTypeNode(visited))
          return context.factory.updateUnionTypeNode(
            visited,
            context.factory.createNodeArray([...visited.types].sort(compare)),
          )
        if (
          sortProperties &&
          ts.isTypeLiteralNode(visited) &&
          visited.members.every(ts.isPropertySignature)
        )
          return context.factory.updateTypeLiteralNode(
            visited,
            context.factory.createNodeArray([...visited.members].sort(compare)),
          )
        return visited
      }
      return visit(root)
    },
  ])
  const signature = printNode(result.transformed[0]!)
  result.dispose()
  return signature
}
