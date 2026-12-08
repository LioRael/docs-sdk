import { createRequire } from "node:module"
import type {
  Expression,
  JsxChild,
  JsxOpeningLikeElement,
  ObjectLiteralExpression,
} from "typescript"

const require = createRequire(import.meta.url)
const themeModules = new Set(["@docs-sdk-dev/solid/theme", "@docs-sdk-dev/react/theme"])
const passiveElements = new Set([
  "a",
  "abbr",
  "b",
  "br",
  "div",
  "em",
  "i",
  "p",
  "small",
  "span",
  "strong",
])
const passiveAttributes = new Set([
  "class",
  "className",
  "href",
  "id",
  "lang",
  "rel",
  "role",
  "target",
  "title",
])

/** Prove the small literal subset that cannot introduce a client activation marker. */
export function hasPassiveThemeSlots(source: string, text: string) {
  const ts = require("typescript") as typeof import("typescript")
  const file = ts.createSourceFile(source, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const themes = new Set<string>()
  const slots = new Set<string>()
  let declaration: Expression | undefined

  function name(node: import("typescript").Node) {
    return ts.isIdentifier(node) || ts.isStringLiteral(node) ? node.text : undefined
  }
  function literalObject(
    object: ObjectLiteralExpression,
    accept: (key: string, value: Expression) => boolean,
  ) {
    return object.properties.every((property) => {
      if (!ts.isPropertyAssignment(property)) return false
      const key = name(property.name)
      return key !== undefined && accept(key, property.initializer)
    })
  }
  function tokens(value: Expression): boolean {
    return ts.isObjectLiteralExpression(value)
      ? literalObject(value, (_key, field) => tokens(field))
      : ts.isStringLiteral(value) || ts.isNumericLiteral(value)
  }
  function passiveTag(node: JsxOpeningLikeElement) {
    const tag = name(node.tagName)
    return (
      tag !== undefined &&
      passiveElements.has(tag) &&
      node.attributes.properties.every((attribute) => {
        if (!ts.isJsxAttribute(attribute)) return false
        const key = name(attribute.name)
        return (
          key !== undefined &&
          (passiveAttributes.has(key) || key.startsWith("aria-")) &&
          (!attribute.initializer || ts.isStringLiteral(attribute.initializer))
        )
      })
    )
  }
  function passiveMarkup(node: Expression | JsxChild, children?: string): boolean {
    if (ts.isParenthesizedExpression(node)) return passiveMarkup(node.expression, children)
    if (ts.isJsxSelfClosingElement(node)) return passiveTag(node)
    if (ts.isJsxElement(node))
      return (
        passiveTag(node.openingElement) &&
        node.children.every((item) => passiveMarkup(item, children))
      )
    if (ts.isJsxFragment(node)) return node.children.every((item) => passiveMarkup(item, children))
    if (ts.isJsxExpression(node))
      return !node.dotDotDotToken && (!node.expression || passiveMarkup(node.expression, children))
    if (ts.isIdentifier(node)) return node.text === children
    return ts.isJsxText(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)
  }

  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement)) {
      if (statement.importClause?.isTypeOnly) continue
      const module = statement.moduleSpecifier
      const imports = statement.importClause?.namedBindings
      if (
        !ts.isStringLiteral(module) ||
        !themeModules.has(module.text) ||
        statement.importClause?.name ||
        !imports ||
        !ts.isNamedImports(imports)
      )
        return false
      for (const specifier of imports.elements) {
        if (specifier.isTypeOnly) continue
        const imported = (specifier.propertyName ?? specifier.name).text
        if (imported === "defineTheme") themes.add(specifier.name.text)
        else if (imported === "staticRegion") slots.add(specifier.name.text)
        else return false
      }
    } else if (ts.isExportAssignment(statement) && !statement.isExportEquals && !declaration) {
      declaration = statement.expression
    } else if (!ts.isTypeAliasDeclaration(statement) && !ts.isInterfaceDeclaration(statement)) {
      return false
    }
  }
  if (
    declaration &&
    ts.isCallExpression(declaration) &&
    ts.isIdentifier(declaration.expression) &&
    themes.has(declaration.expression.text) &&
    declaration.arguments.length === 1
  )
    declaration = declaration.arguments[0]
  if (!declaration || !ts.isObjectLiteralExpression(declaration)) return false
  return literalObject(declaration, (key, value) => {
    if (key === "tokens") return tokens(value)
    if (key !== "slots" || !ts.isObjectLiteralExpression(value)) return false
    return literalObject(value, (_name, component) => {
      if (component.kind === ts.SyntaxKind.NullKeyword) return true
      if (
        !ts.isCallExpression(component) ||
        !ts.isIdentifier(component.expression) ||
        !slots.has(component.expression.text) ||
        component.arguments.length !== 1
      )
        return false
      const render = component.arguments[0]!
      if (!ts.isArrowFunction(render) || ts.isBlock(render.body)) return false
      if (!render.parameters.length) return passiveMarkup(render.body)
      const [parameter] = render.parameters
      if (
        render.parameters.length !== 1 ||
        !parameter ||
        parameter.initializer ||
        parameter.dotDotDotToken ||
        !ts.isObjectBindingPattern(parameter.name)
      )
        return false
      const [binding] = parameter.name.elements
      if (
        parameter.name.elements.length !== 1 ||
        !binding ||
        !ts.isIdentifier(binding.name) ||
        name(binding.propertyName ?? binding.name) !== "children" ||
        binding.initializer ||
        binding.dotDotDotToken
      )
        return false
      return passiveMarkup(render.body, binding.name.text)
    })
  })
}
