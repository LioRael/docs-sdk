import ts from "typescript"

// Match the imported contract, never a coincidentally named local type. Reading the
// type arguments also works in a captured workspace without framework declarations.
function importedType(node: ts.TypeNode, checker: ts.TypeChecker) {
  if (
    ts.isImportTypeNode(node) &&
    ts.isLiteralTypeNode(node.argument) &&
    ts.isStringLiteral(node.argument.literal) &&
    node.qualifier &&
    ts.isIdentifier(node.qualifier)
  )
    return {
      module: node.argument.literal.text,
      name: node.qualifier.text,
      args: node.typeArguments,
    }
  if (!ts.isTypeReferenceNode(node)) return
  const ref = node.typeName
  const binding = checker.getSymbolAtLocation(ts.isIdentifier(ref) ? ref : ref.left)
    ?.declarations?.[0]
  if (!binding) return
  const owner = ts.findAncestor(binding, ts.isImportDeclaration)
  if (!owner || !ts.isStringLiteral(owner.moduleSpecifier)) return
  const name =
    ts.isImportSpecifier(binding) && ts.isIdentifier(ref)
      ? (binding.propertyName ?? binding.name).text
      : (ts.isNamespaceImport(binding) || ts.isImportClause(binding)) && ts.isQualifiedName(ref)
        ? ref.right.text
        : undefined
  if (name) return { module: owner.moduleSpecifier.text, name, args: node.typeArguments }
}

export function componentContract(declaration: ts.Declaration, checker: ts.TypeChecker) {
  if (!ts.isVariableDeclaration(declaration) || !declaration.type) return
  const binding = importedType(declaration.type, checker)
  const props = binding?.args?.[0]
  if (!binding || !props) return
  if (binding.module === "svelte" && binding.name === "Component")
    return { framework: "svelte" as const, props }
  if (binding.module === "react" && ["FC", "FunctionComponent"].includes(binding.name))
    return { framework: "react" as const, props }
  if (binding.module === "solid-js" && binding.name === "Component")
    return { framework: "solid" as const, props }
  if (binding.module !== "vue") return
  if (binding.name === "FunctionalComponent")
    return { framework: "vue" as const, props, events: binding.args?.[1], slots: binding.args?.[2] }
  if (binding.name === "DefineComponent") {
    // Vue's first generic may describe runtime prop options. The public instance
    // resolves constructors, defaults and required flags to the actual caller API.
    const instance = checker
      .getTypeAtLocation(declaration)
      .getConstructSignatures()[0]
      ?.getReturnType()
    const exposed = instance?.getProperty("$props")
    const slots = binding.args?.[12]
    const slotType = slots && importedType(slots, checker)
    return {
      framework: "vue" as const,
      props,
      publicProps: exposed && checker.getTypeOfSymbolAtLocation(exposed, declaration),
      events: binding.args?.[7],
      slots:
        slotType?.module === "vue" && slotType.name === "SlotsType"
          ? slotType.args?.[0]
          : undefined,
    }
  }
}

export function isSnippet(node: ts.Declaration, checker: ts.TypeChecker) {
  if (!ts.isPropertySignature(node) || !node.type) return false
  const type = importedType(node.type, checker)
  return type?.module === "svelte" && type.name === "Snippet"
}
