import { createDimensionRegistry, matchesCondition, type Context } from "@docs-sdk-dev/reader"
import { maskMdxFrontmatter, parseMdx } from "./markdown-mdx.js"
import { DocsError } from "./model.js"

type Root = ReturnType<typeof parseMdx>
type Node = Root | Root["children"][number]

function isElement(node: Node) {
  return node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement"
}

function hasContextGroup(node: Node): boolean {
  return (
    (isElement(node) && node.name === "ContextContent") ||
    ("children" in node && node.children.some(hasContextGroup))
  )
}

/** Compile finite authoring conditions through the regular Markdown and MDX pipeline. */
export function contextualMarkdown(
  text: string,
  source: string,
  dimensions: readonly { name: string; values: readonly string[]; default?: string }[],
  inherited: Record<string, string> = {},
  resolve?: (
    keys: ReadonlySet<string>,
    inherited: Context,
  ) => {
    current: Context
    variants: { context: Context; requested: Context }[]
  },
) {
  if (!/\.mdx?$/.test(source) || !text.includes("<ContextContent")) return
  const tree = parseMdx(maskMdxFrontmatter(text, source))
  const axes = new Map(dimensions.map((axis) => [axis.name, axis]))
  const reads = new Set<string>()
  const groups: {
    from: number
    to: number
    cases: { selector: Record<string, string[]>; from: number; to: number }[]
  }[] = []
  function invalid(message: string, node: Node): never {
    throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, {
      source,
      line: node.position?.start.line,
    })
  }
  function range(node: Node) {
    return { from: node.position!.start.offset!, to: node.position!.end.offset! }
  }
  function visit(node: Node) {
    if (
      isElement(node) &&
      node.name === "When" &&
      !node.attributes.some(
        (attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "test",
      )
    )
      invalid("When must be inside ContextContent.", node)
    if (!isElement(node) || node.name !== "ContextContent") {
      if ("children" in node) node.children.forEach(visit)
      return
    }
    if (node.type !== "mdxJsxFlowElement" || node.attributes.length || !node.children.length)
      invalid("ContextContent needs block-level When branches.", node)
    const cases = node.children.map((item) => {
      if (item.type !== "mdxJsxFlowElement" || item.name !== "When")
        invalid("Only When branches may appear directly inside ContextContent.", item)
      const selector: Record<string, string[]> = {}
      Object.setPrototypeOf(selector, null)
      for (const attribute of item.attributes) {
        if (attribute.type !== "mdxJsxAttribute")
          invalid("When needs declared Dimension values.", item)
        const axis = axes.get(attribute.name)
        const values =
          typeof attribute.value === "string" ? attribute.value.trim().split(/\s+/) : []
        if (!axis || !values.length || values.some((value) => !axis.values.includes(value)))
          invalid("When needs declared Dimension values.", item)
        if (Object.hasOwn(selector, axis.name)) invalid("When repeats " + axis.name + ".", item)
        selector[axis.name] = values
        reads.add(axis.name)
      }
      const { children } = item
      if (children.some(hasContextGroup))
        invalid("Place ContextContent groups beside one another.", item)
      const empty = range(item).to
      return {
        selector,
        from: children[0] ? range(children[0]).from : empty,
        to: children.length ? range(children.at(-1)!).to : empty,
      }
    })
    groups.push({ ...range(node), cases })
  }
  visit(tree)
  if (!groups.length) return
  const keys = new Set([...reads].filter((name) => !Object.hasOwn(inherited, name)))
  const identity = { scope: "", id: "" }
  const project =
    resolve ??
    ((keys: ReadonlySet<string>, fixed: Context) =>
      createDimensionRegistry(
        [],
        [
          {
            owner: { kind: "project" },
            source,
            definitions: Object.fromEntries(
              dimensions.map(({ name, ...axis }) => [
                name,
                { ...axis, kind: "preference" as const },
              ]),
            ),
          },
        ],
      ).projections(identity, keys, fixed))
  const pad = (from: number, to: number) => text.slice(from, to).replace(/[^\r\n]/g, "")
  function select(context: Record<string, string>) {
    const effective = { ...inherited, ...context }
    let from = 0
    let output = ""
    for (const group of groups) {
      const matches = group.cases.filter(({ selector }) => matchesCondition(selector, effective))
      const candidates = matches.filter(
        ({ selector }) =>
          !matches.some(
            ({ selector: other }) =>
              Object.entries(selector).every(([name, values]) =>
                other[name]?.every((value) => values.includes(value)),
              ) &&
              (Object.keys(other).length > Object.keys(selector).length ||
                Object.entries(selector).some(
                  ([name, values]) => other[name]!.length < values.length,
                )),
          ),
      )
      if (candidates.length > 1)
        throw new DocsError(
          "DOCS_CONTEXT_CONTENT_INVALID",
          "ContextContent has overlapping branches for " + JSON.stringify(context) + ".",
          { source },
        )
      const selected = candidates[0]
      output += text.slice(from, group.from)
      output += selected
        ? pad(group.from, selected.from) +
          text.slice(selected.from, selected.to) +
          pad(selected.to, group.to)
        : pad(group.from, group.to)
      from = group.to
    }
    return output + text.slice(from)
  }
  const { current, variants } = project(keys, inherited)
  return {
    context: current,
    text: select(current),
    variants: variants.map(({ context, requested }) => ({
      context,
      requested,
      text: select(context),
    })),
  }
}

/** Materialize Fumadocs show blocks for a host-declared static route. Unknown expressions remain for migration diagnostics. */
export function materializeFumadocsConditions(
  text: string,
  props: Readonly<Record<string, string>>,
) {
  const edits: { start: number; end: number }[] = []
  function condition(source: string) {
    const groups: boolean[] = []
    for (const group of source.split("||")) {
      const terms: boolean[] = []
      for (const term of group.split("&&")) {
        const match =
          /^\s*props\.([A-Za-z_$][\w$]*)\s*(===|!==)\s*(['"])([A-Za-z0-9_.-]+)\3\s*$/.exec(term)
        if (!match || !Object.hasOwn(props, match[1]!)) return undefined
        terms.push((props[match[1]!] === match[4]) === (match[2] === "==="))
      }
      groups.push(terms.every(Boolean))
    }
    return groups.some(Boolean)
  }
  function visit(node: Node) {
    if (isElement(node) && node.name === "show") {
      const [attribute] = node.attributes
      const value = attribute?.type === "mdxJsxAttribute" ? attribute.value : undefined
      const start = node.position?.start.offset,
        end = node.position?.end.offset
      if (
        node.attributes.length === 1 &&
        attribute?.type === "mdxJsxAttribute" &&
        attribute.name === "when" &&
        typeof value === "object" &&
        value?.type === "mdxJsxAttributeValueExpression" &&
        start !== undefined &&
        end !== undefined
      ) {
        const keep = condition(value.value)
        if (keep === false) {
          edits.push({ start, end })
          return
        }
        const range = text.slice(start, end)
        const opening = /^<show\s+when\s*=\s*\{[^{}]*\}\s*>/.exec(range)
        const closing = /<\/show\s*>$/.exec(range)
        if (keep && opening && closing) {
          edits.push(
            { start, end: start + opening[0].length },
            { start: end - closing[0].length, end },
          )
        }
      }
    }
    if ("children" in node) node.children.forEach(visit)
  }
  if (!text.includes("<show")) return text
  visit(parseMdx(text))
  for (const edit of edits.sort((a, b) => b.start - a.start))
    text = text.slice(0, edit.start) + text.slice(edit.end)
  return text
}
