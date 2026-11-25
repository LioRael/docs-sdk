import { readFileSync } from "node:fs"
import ts from "typescript"
import { DocsError, type Context, type EntityInput, type Provenance, type ReadSource } from "@docs-sdk-dev/core"

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
export const extractor = { name: "@docs-sdk-dev/typescript", version }

export interface PropFact { name: string; type: string; required: boolean; description: string }
export interface LineRange { start: number; end: number }
export interface ExtractedComponent {
  /** The exported function name. */
  name: string
  source: string
  revision: string
  propsType: string
  range: LineRange
  props: (PropFact & { range: LineRange })[]
}

/**
 * Read one exported component function and its local props interface. Props keep declaration order and their
 * 1-based line ranges. Other component shapes are reported as DOCS_COMPONENT_PROPS rather than guessed.
 */
export async function extractComponent(read: ReadSource, input: { source: string; export: string }): Promise<ExtractedComponent> {
  const { text, revision } = await read(input.source)
  const file = ts.createSourceFile(input.source, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const fn = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === input.export
    && node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) as ts.FunctionDeclaration | undefined
  const propsType = fn?.parameters[0]?.type?.getText(file)
  const props = file.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === propsType) as ts.InterfaceDeclaration | undefined
  if (!fn || !props || !propsType)
    throw new DocsError("DOCS_COMPONENT_PROPS", `Expected exported function ${input.export} with a local props interface.`, { source: input.source })
  const lines = (node: ts.Node): LineRange => ({ start: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
    end: file.getLineAndCharacterOfPosition(node.getEnd()).line + 1 })
  return {
    name: input.export, source: input.source, revision, propsType, range: lines(fn),
    props: props.members.filter(ts.isPropertySignature).map(property => {
      const doc = ts.getJSDocCommentsAndTags(property).find(ts.isJSDoc)?.comment
      return { name: property.name.getText(file), type: property.type?.getText(file) ?? "unknown",
        required: !property.questionToken, description: typeof doc === "string" ? doc : "", range: lines(property) }
    }),
  }
}

export interface ComponentEntityIds { component: string; symbol: string; props: Record<string, string> }

/**
 * Turn an extraction into entities: the source symbol, the component derived from it, and one prop entity per
 * prop in declaration order. `id` names the component entity, such as `component:components/button`.
 */
export function componentEntities(component: ExtractedComponent, options: { id: string; context?: Context }) {
  if (!options.id.startsWith("component:"))
    throw new DocsError("DOCS_ENTITY_INVALID_ID", `Component entity ID ${options.id} must start with component:.`, { source: component.source })
  const path = options.id.slice("component:".length)
  const ids: ComponentEntityIds = { component: options.id, symbol: `symbol:${component.source}#${component.name}`,
    props: Object.fromEntries(component.props.map(prop => [prop.name, `prop:${path}#${prop.name}`])) }
  const at = (range: LineRange, symbol: string): Provenance =>
    ({ source: component.source, revision: component.revision, symbol, range, extractor, evidence: "extracted" })
  const context = options.context ?? {}
  const entities: EntityInput[] = [
    { id: ids.symbol, type: "symbol", context, provenance: [at(component.range, component.name)],
      data: { name: component.name, kind: "function", file: component.source, propsType: component.propsType } },
    { id: ids.component, type: "component", context, provenance: [at(component.range, component.name)],
      data: { name: component.name, source: component.source },
      relations: [{ type: "derivedFrom", target: ids.symbol, evidence: "extracted" },
        ...component.props.map((prop, order) => ({ type: "contains" as const, target: ids.props[prop.name]!, evidence: "extracted" as const, order }))] },
    ...component.props.map(({ range, ...prop }): EntityInput => ({ id: ids.props[prop.name]!, type: "prop", context, data: prop,
      provenance: [at(range, `${component.propsType}.${prop.name}`)],
      relations: [{ type: "derivedFrom", target: ids.symbol, evidence: "extracted" }] })),
  ]
  return { ids, entities }
}
