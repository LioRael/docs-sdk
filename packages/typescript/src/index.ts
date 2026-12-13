import { publicComponentSymbol } from "./component-symbols.js"
import { componentContract, isSnippet } from "./component-contract.js"
import { reactRender } from "./react-render.js"
import metadata from "../package.json" with { type: "json" }
import ts from "typescript"
import {
  DocsError,
  type Context,
  type EntityInput,
  type Provenance,
  type ReadSource,
} from "@docs-sdk-dev/core"

export const extractor = { name: metadata.name, version: metadata.version }

/**
 * `default` comes from a `@default` (or `@defaultValue`) JSDoc tag. `deprecated` is present when the prop has a
 * `@deprecated` tag and holds its message, which may be empty. Both are absent otherwise.
 */
export interface PropFact {
  name: string
  type: string
  required: boolean
  description: string
  default?: string
  deprecated?: string
  role?: "variant" | "event" | "slot"
  variants?: readonly string[]
}
export interface LineRange {
  start: number
  end: number
}
interface SourceLocation {
  source: string
  revision: string
  git?: Provenance["git"]
}
type PropDeclaration = SourceLocation & { symbol: string }
export interface ExtractedComponent extends SourceLocation {
  /** The exported function name. */
  name: string
  /** Declaration name when the public entry re-exports the component under an alias. */
  declarationName?: string
  propsType: string
  range: LineRange
  framework?: "solid" | "react" | "vue" | "svelte"
  events?: ExtractedComponent["props"]
  slots?: ExtractedComponent["props"]
  props: (PropFact & {
    range: LineRange
    declaration?: PropDeclaration
    /** Other declarations that contribute to the same TypeChecker prop. */
    additionalDeclarations?: (PropDeclaration & { range: LineRange })[]
  })[]
}

/**
 * Read one exported component and its local props type. The component is `export function X(props: P)`, or
 * `export const X = (props: P) => …` (an arrow or function expression), or `const X: Component<P> = …` where the props
 * type is the annotation's first type argument; it may also be exported later with `export { X }`. The props type is a
 * local `interface` (with props from the local interfaces it extends first; bases from other modules are not read) or a
 * local `type P = { … }`. Props keep
 * declaration order and their 1-based line ranges. Other shapes are reported as DOCS_COMPONENT_PROPS rather than guessed.
 */
export async function extractComponent(
  read: ReadSource,
  input: { source: string; export: string },
): Promise<ExtractedComponent> {
  const { text, revision, git } = await read(input.source)
  const file = ts.createSourceFile(
    input.source,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  )
  const fail = (message: string): never => {
    throw new DocsError("DOCS_COMPONENT_PROPS", input.export + ": " + message, {
      source: input.source,
    })
  }
  const exported = (node: ts.Node) =>
    ts.canHaveModifiers(node) &&
    !!ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
  const listed = file.statements.some(
    (node) =>
      ts.isExportDeclaration(node) &&
      !node.moduleSpecifier &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause) &&
      node.exportClause.elements.some(
        (element) =>
          element.name.text === input.export &&
          (element.propertyName ?? element.name).text === input.export,
      ),
  )

  // The declaration and the type its props are written with.
  let declaration: ts.Node | undefined
  let propsNode: ts.TypeNode | undefined
  for (const node of file.statements) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === input.export) {
      declaration = node
      propsNode = node.parameters[0]?.type
    } else if (ts.isVariableStatement(node)) {
      const variable = node.declarationList.declarations.find(
        (item) => ts.isIdentifier(item.name) && item.name.text === input.export,
      )
      if (!variable) continue
      declaration = node
      const fn =
        variable.initializer &&
        (ts.isArrowFunction(variable.initializer) || ts.isFunctionExpression(variable.initializer))
          ? variable.initializer
          : undefined
      const annotation =
        variable.type && ts.isTypeReferenceNode(variable.type)
          ? variable.type.typeArguments?.[0]
          : undefined
      propsNode = fn?.parameters[0]?.type ?? annotation
    }
  }
  if (!declaration || !(exported(declaration) || listed))
    fail(
      `Expected an exported component ${input.export}: a function, or a const holding an arrow or function expression.`,
    )
  if (!propsNode || !ts.isTypeReferenceNode(propsNode) || !ts.isIdentifier(propsNode.typeName))
    fail(`Expected ${input.export}'s props to be typed with a local interface or type alias.`)
  const propsType = (propsNode as ts.TypeReferenceNode).typeName.getText(file)

  const lines = (node: ts.Node): LineRange => ({
    start: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
    end: file.getLineAndCharacterOfPosition(node.getEnd()).line + 1,
  })
  const active = new Set<string>()
  const completed = new Set<string>()
  const members = (name: string): Member[] => {
    if (active.has(name)) fail(`${name} extends itself.`)
    if (completed.has(name)) return []
    active.add(name)
    const local = file.statements.find(
      (node) =>
        (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
        node.name.text === name,
    )
    if (local && ts.isInterfaceDeclaration(local)) {
      const inherited = (local.heritageClauses ?? [])
        .flatMap((clause) => clause.types)
        .flatMap((base) => {
          const baseName = ts.isIdentifier(base.expression) ? base.expression.text : undefined
          const declared =
            baseName &&
            file.statements.some(
              (node) =>
                (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
                node.name.text === baseName,
            )
          // Bases from other modules (such as DOM attribute types) are not read; their props are left out, as before.
          return declared ? members(baseName) : []
        })
      active.delete(name)
      completed.add(name)
      return [...inherited, ...local.members.filter(isMember)]
    }
    if (local && ts.isTypeAliasDeclaration(local) && ts.isTypeLiteralNode(local.type)) {
      active.delete(name)
      completed.add(name)
      return local.type.members.filter(isMember)
    }
    return fail(`Expected ${name} to be a local interface or a type alias of an object type.`)
  }
  // Quoted names (`"aria-label"`) read as their text; computed names keep their source text.
  const nameOf = (member: Member) =>
    ts.isIdentifier(member.name) ||
    ts.isStringLiteral(member.name) ||
    ts.isNumericLiteral(member.name)
      ? member.name.text
      : member.name.getText(file)
  // A method signature (`onPress(event: Event): void`) is a prop holding a function of that signature.
  const typeOf = (member: Member) =>
    ts.isMethodSignature(member)
      ? `${member.typeParameters ? `<${member.typeParameters.map((item) => item.getText(file)).join(", ")}>` : ""}(${member.parameters.map((item) => item.getText(file)).join(", ")}) => ${member.type?.getText(file) ?? "void"}`
      : (member.type?.getText(file) ?? "unknown")
  const properties = new Map<string, Member>()
  for (const property of members(propsType)) properties.set(nameOf(property), property)
  return {
    name: input.export,
    source: input.source,
    revision,
    ...(git && { git }),
    propsType,
    range: lines(declaration!),
    props: [...properties.values()].map((property) => {
      const doc = ts.getJSDocCommentsAndTags(property).find(ts.isJSDoc)
      const tag = (...names: string[]) =>
        doc?.tags?.find((item) => names.includes(item.tagName.text))
      const text = (comment: string | ts.NodeArray<ts.JSDocComment> | undefined) =>
        (ts.getTextOfJSDocComment(comment) ?? "").trim()
      const fallback = tag("default", "defaultValue")
      const deprecation = tag("deprecated")
      return {
        name: nameOf(property),
        type: typeOf(property),
        required: !property.questionToken,
        description: text(doc?.comment),
        ...(fallback ? { default: text(fallback.comment) } : {}),
        ...(deprecation ? { deprecated: text(deprecation.comment) } : {}),
        range: lines(property),
      }
    }),
  }
}

type Member = ts.PropertySignature | ts.MethodSignature
const isMember = (node: ts.Node): node is Member =>
  ts.isPropertySignature(node) || ts.isMethodSignature(node)

/**
 * Extract from a host-owned, type-checked Program. The host maps each contributing source file to
 * a stable source identity and the revision of those exact bytes, including imported declarations.
 */
export function extractProgramComponent(
  program: ts.Program,
  input: { source: string; export: string; props?: "local" | readonly string[] },
  locate: (file: ts.SourceFile) => SourceLocation,
): ExtractedComponent {
  const fail = (message: string): never => {
    throw new DocsError("DOCS_COMPONENT_PROPS", input.export + ": " + message, {
      source: input.source,
    })
  }
  const checker = program.getTypeChecker()
  const entry =
    program.getSourceFile(input.source) ?? fail(`Missing program source ${input.source}.`)
  const module = checker.getSymbolAtLocation(entry) ?? fail("Expected an exported module.")
  const symbol =
    publicComponentSymbol(module, input.export, checker) ?? fail(`Missing export ${input.export}.`)
  const declaration = symbol.valueDeclaration ?? fail("Expected a component value declaration.")
  const contract = componentContract(declaration, checker)
  const wrapped = reactRender(declaration, checker)
  function propsType() {
    if (contract) return checker.getTypeFromTypeNode(contract.props)
    if (wrapped?.props) return checker.getTypeFromTypeNode(wrapped.props)
    const signatures = checker.getTypeOfSymbolAtLocation(symbol, declaration).getCallSignatures()
    if (signatures.length !== 1) return fail("Expected one callable component signature.")
    const params = signatures[0]!.getParameters()
    if (params.length > 1) return fail("Expected one props parameter.")
    if (params.length)
      return checker.getTypeOfSymbolAtLocation(
        params[0]!,
        params[0]!.valueDeclaration ?? declaration,
      )
  }
  const range = (node: ts.Node) => {
    const file = node.getSourceFile()
    return {
      start: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
      end: file.getLineAndCharacterOfPosition(node.getEnd() - 1).line + 1,
    }
  }
  const result: ExtractedComponent = {
    name: input.export,
    ...(contract && { framework: contract.framework }),
    ...(symbol.name !== input.export && { declarationName: symbol.name }),
    ...locate(declaration.getSourceFile()),
    propsType: "{}",
    range: range(declaration),
    props: [],
  }
  const type = propsType()
  if (!type) {
    if (input.props !== "local" && input.props?.length)
      fail(`Missing selected prop ${input.props[0]} of ${input.export}.`)
    return result
  }
  if (
    !(type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) &&
    !(input.props && type.isUnion())
  )
    fail(`Expected concrete object props for ${input.export}.`)
  if (!input.props && checker.getIndexInfosOfType(type).length)
    fail("Props with index signatures require a handwritten reference.")
  const flags = ts.TypeFormatFlags.NoTruncation
  result.propsType = checker.typeToString(type, declaration, flags)
  const properties =
    input.props === "local"
      ? checker
          .getPropertiesOfType(type)
          .filter((prop) =>
            prop
              .getDeclarations()
              ?.some((node) => !node.getSourceFile().fileName.includes("/node_modules/")),
          )
      : input.props
        ? [...new Set(input.props)].map(
            (name) =>
              checker.getPropertyOfType(type, name) ??
              fail(`Missing selected prop ${name} of ${input.export}.`),
          )
        : checker.getPropertiesOfType(type)
  function fact(prop: ts.Symbol, role?: PropFact["role"]): ExtractedComponent["props"][number] {
    const declarations = prop.getDeclarations() ?? []
    const node =
      prop.valueDeclaration ?? declarations[0] ?? fail(`Missing declaration for ${prop.name}.`)
    const location = (item: ts.Declaration): PropDeclaration => ({
      ...locate(item.getSourceFile()),
      symbol: prop.name,
    })
    const additionalDeclarations = declarations
      .filter((item) => item !== node)
      .map((item) => ({ ...location(item), range: range(item) }))
    const tags = prop.getJsDocTags(checker)
    const fallback = tags.find((tag) => tag.name === "default" || tag.name === "defaultValue")
    const deprecated = tags.find((tag) => tag.name === "deprecated")
    const exposed = (!role && contract?.publicProps?.getProperty(prop.name)) || prop
    const valueType = checker.getTypeOfSymbolAtLocation(exposed, node)
    const value = checker.getNonNullableType(valueType)
    const variants =
      value.isUnion() && value.types.every((t) => t.isStringLiteral())
        ? value.types.map((t) => t.value)
        : undefined
    if (!role) {
      const tag = tags.find(
        (tag) => tag.name === "event" || tag.name === "slot" || tag.name === "variant",
      )?.name
      if (tag === "slot" || tag === "variant" || tag === "event") role = tag
      else if (prop.name === "children" || isSnippet(node, checker)) role = "slot"
      else if (/^on[A-Z:]/.test(prop.name) && value.getCallSignatures().length) role = "event"
      else if (variants) role = "variant"
    }
    return {
      ...(role && { role }),
      ...(variants && role === "variant" && { variants }),
      name: prop.name,
      required: !(exposed.flags & ts.SymbolFlags.Optional),
      type: checker.typeToString(valueType, node, flags),
      description: ts.displayPartsToString(prop.getDocumentationComment(checker)),
      ...(fallback && { default: ts.displayPartsToString(fallback.text) }),
      ...(deprecated && { deprecated: ts.displayPartsToString(deprecated.text) }),
      range: range(node),
      declaration: location(node),
      ...(additionalDeclarations.length > 0 && { additionalDeclarations }),
    }
  }
  result.props = properties.map((prop) => fact(prop))
  // Vue's separate event and slot maps are not JSX inputs. Never offer them as editable props.
  for (const [key, role] of [
    ["events", "event"],
    ["slots", "slot"],
  ] as const) {
    const member = contract?.[key]
    if (!member) continue
    const type = checker.getTypeFromTypeNode(member)
    if (
      !(type.flags & ts.TypeFlags.Object) ||
      checker.isArrayType(type) ||
      checker.isTupleType(type)
    )
      continue
    const facts = checker.getPropertiesOfType(type).map((symbol) => fact(symbol, role))
    if (facts.length) result[key] = facts
  }
  return result
}

export interface ComponentEntityIds {
  component: string
  symbol: string
  props: Record<string, string>
}

/**
 * Turn an extraction into entities: the source symbol, the component derived from it, and one prop entity per
 * prop in declaration order. `id` names the component entity, such as `component:components/button`.
 */
export function componentEntities(
  component: ExtractedComponent,
  options: { id: string; context?: Context },
) {
  if (!options.id.startsWith("component:"))
    throw new DocsError(
      "DOCS_ENTITY_INVALID_ID",
      `Component entity ID ${options.id} must start with component:.`,
      { source: component.source },
    )
  const path = options.id.slice("component:".length)
  const declared = component.declarationName ?? component.name
  const ids: ComponentEntityIds = {
    component: options.id,
    symbol: `symbol:${component.source}#${declared}`,
    props: Object.fromEntries(
      component.props.map((prop) => [prop.name, `prop:${path}#${prop.name}`]),
    ),
  }
  const at = (range: LineRange, symbol: string, file: SourceLocation = component): Provenance => ({
    source: file.source,
    revision: file.revision,
    ...(file.git && { git: file.git }),
    symbol,
    range,
    extractor,
    evidence: "extracted",
  })
  const context = options.context ?? {}
  const members = [
    ...component.props.map((prop) => ({ prop, id: ids.props[prop.name]!, type: "prop" })),
    ...[...(component.events ?? []), ...(component.slots ?? [])].map((prop) => ({
      prop,
      id: "symbol:" + path + "#" + prop.role + "." + prop.name,
      type: "symbol",
    })),
  ]
  const entities: EntityInput[] = [
    {
      id: ids.symbol,
      type: "symbol",
      context,
      provenance: [at(component.range, declared)],
      data: {
        name: declared,
        kind: "function",
        file: component.source,
        propsType: component.propsType,
      },
    },
    {
      id: ids.component,
      type: "component",
      context,
      provenance: [at(component.range, declared)],
      data: {
        name: component.name,
        source: component.source,
        ...(component.framework && { framework: component.framework }),
      },
      relations: [
        { type: "derivedFrom", target: ids.symbol, evidence: "extracted" },
        ...members.map(({ id }, order) => ({
          type: "contains" as const,
          target: id,
          evidence: "extracted" as const,
          order,
        })),
      ],
    },
    ...members.map(
      ({
        id,
        type,
        prop: { range, declaration, additionalDeclarations, ...prop },
      }): EntityInput => ({
        id,
        type,
        context,
        data: prop,
        provenance: [
          at(range, declaration?.symbol ?? `${component.propsType}.${prop.name}`, declaration),
          ...(additionalDeclarations ?? []).map((item) => at(item.range, item.symbol, item)),
        ],
        relations: [{ type: "derivedFrom", target: ids.symbol, evidence: "extracted" }],
      }),
    ),
  ]
  return { ids, entities }
}

/**
 * The props an example passes to its component, when the example is exactly one element of that component with
 * literal props: `<Disclosure title="Advanced options" defaultOpen>Text</Disclosure>` gives
 * `{ title: "Advanced options", defaultOpen: true, children: "Text" }`. A playground starts from these values, so it
 * opens as the example does. Anything else (other elements, expressions, spreads) is not a plain example: undefined.
 */
export function exampleProps(
  text: string,
  source: string,
  component: string,
): Record<string, string | number | boolean> | undefined {
  const file = ts.createSourceFile(source, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  // The default export's returned element: `export default function Example() { return <X … /> }` or an arrow.
  let returned: ts.Expression | undefined
  for (const node of file.statements) {
    const isDefault =
      ts.canHaveModifiers(node) &&
      ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)
    if (ts.isFunctionDeclaration(node) && isDefault && node.body) {
      const statement = node.body.statements.find(ts.isReturnStatement)
      if (node.body.statements.length !== 1 || !statement) return undefined
      returned = statement.expression
    } else if (
      ts.isExportAssignment(node) &&
      !node.isExportEquals &&
      (ts.isArrowFunction(node.expression) || ts.isFunctionExpression(node.expression))
    ) {
      const body = node.expression.body
      returned = ts.isBlock(body)
        ? body.statements.length === 1 && ts.isReturnStatement(body.statements[0]!)
          ? body.statements[0].expression
          : undefined
        : body
    }
  }
  while (returned && ts.isParenthesizedExpression(returned)) returned = returned.expression
  if (!returned) return undefined
  const opening = ts.isJsxSelfClosingElement(returned)
    ? returned
    : ts.isJsxElement(returned)
      ? returned.openingElement
      : undefined
  if (!opening || opening.tagName.getText(file) !== component) return undefined
  const props: Record<string, string | number | boolean> = {}
  for (const attribute of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attribute)) return undefined
    const name = attribute.name.getText(file)
    const initializer = attribute.initializer
    if (!initializer) props[name] = true
    else if (ts.isStringLiteral(initializer)) props[name] = initializer.text
    else if (ts.isJsxExpression(initializer) && initializer.expression) {
      const value = initializer.expression
      if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value))
        props[name] = value.text
      else if (ts.isNumericLiteral(value)) props[name] = Number(value.text)
      else if (
        value.kind === ts.SyntaxKind.TrueKeyword ||
        value.kind === ts.SyntaxKind.FalseKeyword
      )
        props[name] = value.kind === ts.SyntaxKind.TrueKeyword
      else return undefined
    } else return undefined
  }
  if (ts.isJsxElement(returned)) {
    if (returned.children.some((child) => !ts.isJsxText(child))) return undefined
    const children = returned.children
      .map((child) => child.getText(file))
      .join("")
      .replace(/\s+/g, " ")
      .trim()
    if (children) props.children = children
  }
  return props
}

export {
  packageExportCoverage,
  resolvePackageEntries,
  type DocumentedExport,
  type PackageEntry,
} from "./package-exports.js"
export { extractSdkExports, type SdkExport, type SdkExportOptions } from "./sdk-exports.js"
export { components, componentTemplate } from "./components.js"

export { typescriptDeclarations } from "./declarations.js"
export { componentLibrary, sdkReference, type SdkEntryReferenceOptions } from "./presets.js"
export type {
  SdkModuleReferenceOptions,
  SdkPackageReferenceOptions,
  SdkReferenceModule,
  SdkReferenceModuleData,
} from "./module-reference.js"
