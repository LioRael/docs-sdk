import ts from "typescript"
import { editableMdxElements, markdownValueSpans } from "@docs-sdk-dev/core/edit"

export interface AuthoringReference {
  kind:
    | "document"
    | "section"
    | "entity"
    | "template"
    | "outline"
    | "context"
    | "dimension"
    | "dimension-value"
    | "component"
    | "collection"
    | "url"
    | "extension"
  id: string
  owner?: string
  start: number
  end: number
}

function literals(file: string, text: string): AuthoringReference[] {
  const format = file.endsWith(".json")
    ? ts.ScriptKind.JSON
    : file.endsWith(".tsx")
      ? ts.ScriptKind.TSX
      : ts.ScriptKind.TS
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, format)
  const imports = new Map<
    string,
    { binding: ts.ImportSpecifier | ts.NamespaceImport; path: string }
  >()
  const refs: AuthoringReference[] = []
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !/^@docs-sdk-dev\/(?:(?:core|reader)(?:\/|$)|(?:site|node)\/config$)/.test(
        statement.moduleSpecifier.text,
      )
    )
      continue
    const bindings = statement.importClause?.namedBindings
    if (!bindings) continue
    if (ts.isNamespaceImport(bindings))
      imports.set(bindings.name.text, { binding: bindings, path: "" })
    else
      for (const item of bindings.elements)
        imports.set(item.name.text, { binding: item, path: (item.propertyName ?? item.name).text })
  }
  let checker: ts.TypeChecker | undefined
  const typeChecker = () => {
    if (checker) return checker
    const options = { noResolve: true, noLib: true, types: [] }
    const host = ts.createCompilerHost(options)
    const program = ts.createProgram([file], options, {
      ...host,
      getSourceFile: (path) => (path === file ? source : undefined),
      fileExists: (path) => path === file,
      readFile: (path) => (path === file ? text : undefined),
    })
    return (checker = program.getTypeChecker())
  }
  const path = (expression: ts.Expression): string | undefined => {
    if (ts.isIdentifier(expression)) {
      const imported = imports.get(expression.text)
      return imported &&
        typeChecker().getSymbolAtLocation(expression)?.declarations?.includes(imported.binding)
        ? imported.path
        : undefined
    }
    if (ts.isPropertyAccessExpression(expression)) {
      const base = path(expression.expression)
      if (base !== undefined) return (base ? base + "." : "") + expression.name.text
    }
  }
  const name = (property: ts.PropertyName) =>
    ts.isIdentifier(property) || ts.isStringLiteral(property) ? property.text : undefined
  const string = (node: ts.Node | undefined) =>
    node && ts.isStringLiteralLike(node) ? node : undefined
  const property = (node: ts.Node | undefined, key: string) =>
    node && ts.isObjectLiteralExpression(node)
      ? node.properties.find(
          (item): item is ts.PropertyAssignment =>
            ts.isPropertyAssignment(item) && name(item.name) === key,
        )?.initializer
      : undefined
  const add = (kind: AuthoringReference["kind"], node: ts.Node | undefined, owner?: string) => {
    const literal = string(node)
    if (!literal) return
    const start = literal.getStart(source)
    const end = literal.getEnd()
    refs.push({
      kind,
      id: literal.text,
      owner,
      start: start + 1,
      end: end > start + 1 && text[end - 1] === text[start] ? end - 1 : end,
    })
  }
  const target = (object: ts.Node | undefined) => {
    const scope = string(property(object, "scope"))
    const id = string(property(object, "id"))
    if (scope && id) {
      const owner = scope.text + "/" + id.text
      add("section", property(object, "section"), owner)
    }
    add("entity", property(object, "entity"))
  }
  const fields = (object: ts.Node | undefined) => {
    add("template", property(object, "template"))
    add("outline", property(object, "outline"))
    const context = property(object, "context")
    if (context && ts.isObjectLiteralExpression(context))
      for (const field of context.properties) {
        if (ts.isPropertyAssignment(field) && ts.isStringLiteral(field.name))
          add("context", field.name)
      }
    const references = property(object, "references")
    if (references && ts.isArrayLiteralExpression(references))
      for (const entry of references.elements)
        add("entity", string(entry) ?? property(entry, "object"))
    const dimensions = property(object, "dimensions")
    if (dimensions && ts.isObjectLiteralExpression(dimensions))
      for (const dimension of dimensions.properties)
        if (ts.isPropertyAssignment(dimension))
          add("dimension-value", dimension.initializer, name(dimension.name))
  }
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const method = path(node.expression)
      if (method === "doc") {
        const [document, options] = node.arguments
        add("document", document)
        const id = string(document)?.text
        if (id) add("section", property(options, "section"), id)
      } else if (method === "nav.document" || method === "nav.section") {
        const [document, section] = node.arguments
        add("document", document)
        if (method === "nav.section" && string(document))
          add("section", section, string(document)!.text)
      } else if (method === "nav.collection") add("collection", node.arguments[0])
      else if (method === "content.link") add("url", node.arguments[0])
      else if (method === "nav.link") add("url", node.arguments[1])
      else if (method === "content.reference" || method === "entity" || method === "value.entity")
        add("entity", node.arguments[0])
      else if (method === "value.context") add("context", node.arguments[0])
      else if (method === "defineMeta") fields(property(node.arguments[0], "defaults"))
      else if (method === "defineDocument") fields(node.arguments[0])
      else if (method === "defineExtension") {
        const requires = property(node.arguments[0], "requires")
        if (requires && ts.isObjectLiteralExpression(requires))
          for (const dependency of requires.properties)
            if (ts.isPropertyAssignment(dependency)) add("extension", dependency.name)
        const parents = property(node.arguments[0], "extends")
        if (parents && ts.isArrayLiteralExpression(parents))
          for (const parent of parents.elements) add("extension", parent)
        else add("extension", parents)
      }
    } else if (
      ts.isVariableStatement(node) &&
      node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    )
      for (const item of node.declarationList.declarations)
        if (ts.isIdentifier(item.name) && item.name.text === "meta") fields(item.initializer)
    if (format === ts.ScriptKind.JSON) {
      if (ts.isExpressionStatement(node)) {
        fields(node.expression)
        fields(property(node.expression, "defaults"))
      } else if (ts.isObjectLiteralExpression(node)) {
        target(property(node, "include"))
        target(property(node, "reference"))
        const kind = string(property(node, "kind"))?.text
        const type = string(property(node, "type"))?.text
        if (type === "link") add("url", property(node, "url"))
        if (type === "reference") add("entity", property(node, "target"))
        if (kind === "link") add("url", property(node, "href"))
        if (kind === "document") {
          const ref = property(node, "ref")
          if (ref && !string(ref)) target(ref)
          else add("document", ref)
        }
        if (kind === "collection") add("collection", property(node, "collection"))
        if (kind === "context" || kind === "entity") add(kind, property(node, "key"))
      }
    }
    node.forEachChild(visit)
  }
  if (
    format === ts.ScriptKind.JSON &&
    !/(?:^|\/)_meta\.json$/.test(file) &&
    !file.endsWith(".template.json")
  ) {
    const [root] = source.statements
    const kind = root && ts.isExpressionStatement(root) && string(property(root.expression, "kind"))
    if (!kind || !["document", "template", "overlay"].includes(kind.text)) return refs
  }
  visit(source)
  return refs
}

function markdownSyntax(file: string, text: string) {
  const refs: AuthoringReference[] = []
  const add = (kind: AuthoringReference["kind"], id: string, start: number, owner?: string) =>
    refs.push({ kind, id, owner, start, end: start + id.length })
  for (const { start, end } of markdownValueSpans(text, { file, page: true }))
    for (const match of text
      .slice(start, end)
      .matchAll(/\{\{(context|entity)[.:]([^#\s{}]+)(?:#[^{}]*)?\}\}/g)) {
      const index = start + match.index
      if (text[index - 1] !== "\\")
        add(match[1] === "context" ? "context" : "entity", match[2]!, index + match[1]!.length + 3)
    }
  if (!file.endsWith(".mdx")) return refs
  for (const { component, offset, end, attributes } of editableMdxElements(text, {
    file,
    page: true,
    allowCustomElements: true,
  })) {
    const name = /^([A-Z][A-Za-z0-9]*)(?:\.\w+)?$/.exec(component)?.[1]
    if (name) {
      add("component", name, offset + 1)
      const close = text.lastIndexOf("</" + component, end - 1)
      if (close > offset && /^<\/[^>]+>\s*$/.test(text.slice(close, end)))
        add("component", name, close + 2)
    }
    const attribute = (name: string) => {
      const field = attributes.find((attribute) => attribute.name === name)
      if (!field) return
      const original = text.slice(field.start, field.end)
      const quote = original.search(/["']/)
      if (quote === -1 || original.slice(quote + 1, -1) !== field.value) return
      return { value: field.value, start: field.start + quote + 1 }
    }
    if (component === "Include") {
      const target = attribute("ref")
      const section = attribute("section")
      if (target) add("document", target.value, target.start)
      if (target && section) add("section", section.value, section.start, target.value)
    } else if (component === "Reference" || component === "APIReference") {
      const entity = attribute("entity")
      if (entity) add("entity", entity.value, entity.start)
    } else if (component === "Tabs") {
      const context = attribute("context")
      if (context) add("context", context.value, context.start)
    }
    const valueAttributes = [
      ...(component === "Value" ? ["ref"] : []),
      ...attributes.filter(({ name }) => name.startsWith("bind:")).map(({ name }) => name),
    ]
    for (const name of valueAttributes) {
      const attr = attribute(name)
      const token = attr && /^(context|entity)[.:]([^#]+)/.exec(attr.value)
      if (attr && token)
        add(
          token[1] === "context" ? "context" : "entity",
          token[2]!,
          attr.start + token[1]!.length + 1,
        )
    }
  }
  return refs
}

/** Static SDK-authored literals only. Offsets are UTF-16, as used by the editor protocol. */
export function authoringReferences(
  file: string,
  text: string,
  { allowIncomplete = false }: { allowIncomplete?: boolean } = {},
): AuthoringReference[] {
  if (!/\.mdx?$/.test(file)) return literals(file, text)
  const refs: AuthoringReference[] = []
  let partial = false
  try {
    refs.push(...markdownSyntax(file, text))
  } catch {
    partial = allowIncomplete
  }
  const lines = text.split("\n")
  const metaEnd =
    lines[0]?.trim() === "---"
      ? lines.findIndex((line, index) => index > 0 && line.trim() === "---")
      : -1
  let offset = 0
  let group: string | undefined
  let fence: string | undefined
  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/\r$/, "")
    const add = (kind: AuthoringReference["kind"], id: string, start: number, owner?: string) =>
      refs.push({ kind, id, owner, start: offset + start, end: offset + start + id.length })
    if (index > 0 && index < metaEnd) {
      const top = /^(\w+):(?:[ \t]*([\s\S]*))$/.exec(line)
      if (top) {
        group = top[1]
        if (group === "template" || group === "outline") {
          const pair = /^\w+:[ \t]*["']?([\w./-]*)/.exec(line)
          if (pair && (group !== "outline" || pair[1] !== "null"))
            add(group, pair[1]!, pair[0].length - pair[1]!.length)
        }
      } else if (group === "references") {
        const pair = /^[ \t]*(?:-[ \t]*)?(?:object:[ \t]*)?["']?([a-z][\w-]*:[^\s"',#]*)/.exec(line)
        if (pair) add("entity", pair[1]!, pair[0].length - pair[1]!.length)
      } else if (group === "dimensions") {
        const pair = /^\s+(\w[\w-]*):[ \t]*["']?([^\s"'#]*)/.exec(line)
        if (pair) add("dimension-value", pair[2]!, pair[0].length - pair[2]!.length, pair[1])
      }
    } else if (index > metaEnd && partial) {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
      if (marker) {
        if (!fence) fence = marker
        else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined
      } else if (!fence) {
        const prose = line.replace(/(`+)[^`]*?\1/g, (match) => " ".repeat(match.length))
        for (const match of prose.matchAll(/\{\{(context|entity)[.:]([^#\s{}]*)/g))
          add(
            match[1] === "context" ? "context" : "entity",
            match[2]!,
            match.index + match[0].length - match[2]!.length,
          )
        if (file.endsWith(".mdx")) {
          for (const tag of prose.matchAll(
            /<(Include|Reference|APIReference|Value|Tabs)\b[^>]*(?:>|$)/g,
          )) {
            const attribute = (name: string) => {
              const field = new RegExp("\\s" + name + "=([\"'])([^\"']*)").exec(tag[0])
              return (
                field && {
                  value: field[2]!,
                  start: tag.index + field.index + field[0].length - field[2]!.length,
                }
              )
            }
            const field = attribute(
              tag[1] === "Value" || tag[1] === "Include"
                ? "ref"
                : tag[1] === "Tabs"
                  ? "context"
                  : "entity",
            )
            if (!field) continue
            if (tag[1] === "Include") {
              add("document", field.value, field.start)
              const section = attribute("section")
              if (section) add("section", section.value, section.start, field.value)
            } else if (tag[1] === "Tabs") add("context", field.value, field.start)
            else if (tag[1] === "Value") {
              const expression = /^(context|entity)[.:]([^#]*)/.exec(field.value)
              if (expression)
                add(
                  expression[1] === "context" ? "context" : "entity",
                  expression[2]!,
                  field.start + expression[1]!.length + 1,
                )
            } else add("entity", field.value, field.start)
          }
          for (const match of prose.matchAll(/<\/?([A-Z][A-Za-z0-9]*)\b/g))
            add("component", match[1]!, match.index + match[0].length - match[1]!.length)
        }
      }
    }
    offset += raw.length + 1
  }
  return refs
}
