import { createDimensionRegistry, matchesCondition, type Context } from "@docs-sdk-dev/reader"
import { maskMdxFrontmatter, parseMdx } from "./markdown-mdx.js"
import { DocsError } from "./model.js"

type Root = ReturnType<typeof parseMdx>
type Node = Root | Root["children"][number]

function isElement(node: Node) {
  return node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement"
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
  if (!/\.mdx?$/.test(source) || !/<(?:ContextContent|When)\b/.test(text)) return
  const tree = parseMdx(maskMdxFrontmatter(text, source))
  const axes = new Map(dimensions.map((axis) => [axis.name, axis]))
  const reads = new Set<string>()
  type Range = { from: number; to: number }
  type Branch = Range & { selector: Record<string, string[]>; nested: Group[] }
  type Group = Range & { cases: Branch[] }
  const groups: Group[] = []
  function invalid(message: string, node: Node): never {
    throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, {
      source,
      line: node.position?.start.line,
    })
  }
  function range(node: Node) {
    return { from: node.position!.start.offset!, to: node.position!.end.offset! }
  }
  function branch(item: Node): Branch {
    if (item.type !== "mdxJsxFlowElement" || item.name !== "When")
      return invalid(
        "Only block-level When branches may appear directly inside ContextContent.",
        item,
      )
    const selector = Object.create(null) as Record<string, string[]>
    for (const attribute of item.attributes) {
      if (attribute.type !== "mdxJsxAttribute")
        invalid("When needs declared Dimension values.", item)
      const axis = axes.get(attribute.name)
      const values = typeof attribute.value === "string" ? attribute.value.trim().split(/\s+/) : []
      if (!axis || !values.length || values.some((value) => !axis.values.includes(value)))
        invalid("When needs declared Dimension values.", item)
      if (Object.hasOwn(selector, axis.name)) invalid("When repeats " + axis.name + ".", item)
      selector[axis.name] = values
      reads.add(axis.name)
    }
    const { children } = item
    const empty = range(item).to
    const nested: Group[] = []
    for (const child of children) visit(child, nested)
    return {
      selector,
      nested,
      from: children[0] ? range(children[0]).from : empty,
      to: children.length ? range(children.at(-1)!).to : empty,
    }
  }
  function visit(node: Node, output: Group[]) {
    if (
      isElement(node) &&
      node.name === "When" &&
      !node.attributes.some(
        (attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "test",
      )
    ) {
      const candidate = branch(node)
      if (!Object.keys(candidate.selector).length)
        invalid("An independent When needs a declared Dimension.", node)
      output.push({ ...range(node), cases: [candidate] })
    } else if (isElement(node) && node.name === "ContextContent") {
      if (node.type !== "mdxJsxFlowElement" || node.attributes.length || !node.children.length)
        invalid("ContextContent needs block-level When branches.", node)
      output.push({ ...range(node), cases: node.children.map(branch) })
    } else if ("children" in node) {
      for (const child of node.children) visit(child, output)
    }
  }
  visit(tree, groups)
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
  function select(context: Record<string, string>, groups: Group[], start = 0, end = text.length) {
    const effective = { ...inherited, ...context }
    let from = start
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
          select(context, selected.nested, selected.from, selected.to) +
          pad(selected.to, group.to)
        : pad(group.from, group.to)
      from = group.to
    }
    return output + text.slice(from, end)
  }
  const { current, variants } = project(keys, inherited)
  return {
    context: current,
    text: select(current, groups),
    variants: variants.map(({ context, requested }) => ({
      context,
      requested,
      text: select(context, groups),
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
