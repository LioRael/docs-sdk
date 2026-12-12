import ts from "typescript"

export interface SdkMember {
  path: string
  kind: "property" | "parameter" | "result" | "index"
  type: string
  optional?: true
  description?: string
  default?: string
}

// Barrel exports often resolve to the same symbol. Keep the cache scoped to the consumer Program.
const memberCache = new WeakMap<
  ts.TypeChecker,
  {
    members: WeakMap<ts.Symbol, SdkMember[]>
    labels: WeakMap<ts.Node, { type: ts.Type; text: string }>
  }
>()

/** Describe SDK-owned fields without expanding host platform types or recursive objects. */
export function sdkMembers(checker: ts.TypeChecker, symbol: ts.Symbol): SdkMember[] {
  let cached = memberCache.get(checker)
  if (!cached) {
    cached = { members: new WeakMap(), labels: new WeakMap() }
    memberCache.set(checker, cached)
  }
  const { members, labels } = cached
  const existing = members.get(symbol)
  if (existing) return existing
  const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0]
  if (!declaration) return []
  const source = declaration.getSourceFile().fileName
  const projectPrefix = source.includes("/packages/")
    ? source.slice(0, source.lastIndexOf("/packages/") + "/packages/".length)
    : source.slice(0, source.lastIndexOf("/") + 1)
  const isOwn = (node: ts.Node) => {
    const path = node.getSourceFile().fileName
    const marker = "/node_modules/"
    const dependency = path.lastIndexOf(marker)
    if (dependency < 0) return path.startsWith(projectPrefix)
    const specifier = path.slice(dependency + marker.length)
    return specifier.startsWith("@docs-sdk-dev/") || specifier.startsWith("create-docs-sdk/")
  }
  const type =
    symbol.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Class)
      ? checker.getDeclaredTypeOfSymbol(symbol)
      : checker.getTypeOfSymbolAtLocation(symbol, declaration)
  const rows = new Map<string, SdkMember>()
  const active = new Set<ts.Type>()
  // One declaration can be instantiated with different type arguments.
  function typeText(value: ts.Type, at: ts.Node) {
    const label = labels.get(at)
    if (label?.type === value) return label.text
    const text = checker.typeToString(
      value,
      at,
      ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope,
    )
    labels.set(at, { type: value, text })
    return text
  }

  function record(
    path: string,
    kind: SdkMember["kind"],
    value: ts.Type,
    node: ts.Node,
    entry?: ts.Symbol,
  ) {
    const type = typeText(value, node)
    const description = entry && ts.displayPartsToString(entry.getDocumentationComment(checker))
    const defaultTag = entry
      ?.getJsDocTags(checker)
      .find(({ name }) => name === "default" || name === "defaultValue")
    const defaultValue = defaultTag?.text?.map(({ text }) => text).join("")
    const optional = Boolean(
      (entry && entry.flags & ts.SymbolFlags.Optional) ||
      (ts.isParameter(node) && (node.questionToken || node.initializer)),
    )
    const row: SdkMember = {
      path,
      kind,
      type,
      ...(optional && { optional: true as const }),
      ...(description && { description }),
      ...(defaultValue && { default: defaultValue }),
    }
    rows.set(JSON.stringify(row), row)
  }

  function anonymous(value: ts.Type): boolean {
    const type = checker.getNonNullableType(value)
    if (type.aliasSymbol) return false
    if (type.isUnion()) return type.types.some(anonymous)
    return type.getSymbol()?.name.startsWith("__") ?? false
  }

  function visit(value: ts.Type, path: string, depth: number) {
    if (depth > 3 || active.has(value)) return
    const object = checker.getNonNullableType(value)
    if (active.has(object)) return
    active.add(object)
    try {
      if (object.isUnion()) {
        for (const variant of object.types) visit(variant, path, depth)
        return
      }
      if (!(object.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection))) return
      if (checker.isArrayType(object) || checker.isTupleType(object)) return
      const owner = object.aliasSymbol ?? object.getSymbol()
      if (owner?.declarations?.length && !owner.declarations.some(isOwn)) return
      for (const prop of checker.getPropertiesOfType(object)) {
        const node = prop.valueDeclaration ?? prop.declarations?.[0]
        if (
          !node ||
          !isOwn(node) ||
          prop.name.startsWith("__") ||
          (ts.canHaveModifiers(node) &&
            ts
              .getModifiers(node)
              ?.some(
                ({ kind }) =>
                  kind === ts.SyntaxKind.PrivateKeyword || kind === ts.SyntaxKind.ProtectedKeyword,
              ))
        )
          continue
        const field = path ? path + "." + prop.name : prop.name
        const child = checker.getTypeOfSymbolAtLocation(prop, node)
        record(field, "property", child, node, prop)
        if (
          anonymous(child) ||
          (depth === 0 && checker.getNonNullableType(child).getCallSignatures().length > 0)
        )
          visit(child, field, depth + 1)
      }
      for (const index of checker.getIndexInfosOfType(object)) {
        const node = index.declaration
        if (!node || !isOwn(node)) continue
        record(path + "[" + typeText(index.keyType, node) + "]", "index", index.type, node)
      }
      const signatures = [...object.getCallSignatures(), ...object.getConstructSignatures()]
      signatures.forEach((signature, offset) => {
        const node = signature.getDeclaration()
        if (!node || !isOwn(node)) return
        const call = path + (signatures.length > 1 ? "(" + (offset + 1) + ")" : "()")
        for (const parameter of signature.getParameters()) {
          const param = parameter.valueDeclaration ?? node
          const paramType = checker.getTypeOfSymbolAtLocation(parameter, param)
          const field = call + "." + parameter.name
          record(field, "parameter", paramType, param, parameter)
          if (depth < 2 || anonymous(paramType)) visit(paramType, field, depth + 1)
        }
        const result = signature.getReturnType()
        record(call, "result", result, node)
        if (anonymous(result)) visit(result, call, depth + 1)
      })
    } finally {
      active.delete(object)
    }
  }

  visit(type, "", 0)
  const result = [...rows.values()]
  members.set(symbol, result)
  return result
}
