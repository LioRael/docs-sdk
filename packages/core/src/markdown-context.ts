import { createDimensionRegistry, matchesCondition, type Context } from "@docs-sdk-dev/reader"
import { maskMdxFrontmatter, parseMdx } from "./markdown-mdx.js"
import { DocsError } from "./model.js"
import { markdownParser } from "./markdown-parser.js"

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
  const elements = /<(?:ContextContent|When)\b/.test(text)
  const directives = source.endsWith(".md") && /^:::when\b/m.test(text)
  if (!/\.mdx?$/.test(source) || (!elements && !directives)) return
  const masked = maskMdxFrontmatter(text, source)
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
  function selectorValue(
    selector: Record<string, string[]>,
    name: string,
    value: string | undefined,
    fail: (message: string) => never,
  ) {
    const axis = axes.get(name)
    const values = value?.trim().split(/\s+/) ?? []
    if (!axis || !values.length || values.some((value) => !axis.values.includes(value)))
      fail("When needs declared Dimension values.")
    if (Object.hasOwn(selector, name)) fail("When repeats " + name + ".")
    selector[name] = values
    reads.add(name)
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
      selectorValue(
        selector,
        attribute.name,
        typeof attribute.value === "string" ? attribute.value : undefined,
        (message) => invalid(message, item),
      )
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
  function visitDirectives() {
    const literal = new Set<number>()
    const tree = markdownParser.parse(masked)
    function skip(node: (typeof tree.children)[number]) {
      if ((node.type === "code" || node.type === "html") && node.position) {
        for (let line = node.position.start.line; line <= node.position.end.line; line++)
          literal.add(line)
      } else if ("children" in node) node.children.forEach(skip)
    }
    tree.children.forEach(skip)
    type Marker = { start: number; line: number; branch?: Branch }
    const stack: Marker[] = []
    let offset = 0
    for (const [index, raw] of masked.split("\n").entries()) {
      const start = offset
      offset += raw.length + 1
      const line = index + 1
      if (literal.has(line)) continue
      const marker = raw.trimEnd()
      if (marker === ":::") {
        const open = stack.pop()
        if (!open?.branch) continue
        const parent = stack.findLast((entry) => entry.branch)?.branch
        const output = parent?.nested ?? groups
        output.push({
          from: open.start,
          to: Math.min(offset, text.length),
          cases: [{ ...open.branch, to: start }],
        })
      } else if (/^:::(?:restricted|scope|example)\b/.test(marker)) {
        stack.push({ start, line })
      } else if (/^:::when\b/.test(marker)) {
        const fail = (message: string): never => {
          throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, { source, line })
        }
        let attributes = /^:::when\{(.*)\}$/.exec(marker)?.[1]?.trim()
        if (!attributes) fail('Use a Markdown :::when{dimension="value"} block.')
        const selector = Object.create(null) as Record<string, string[]>
        while (attributes) {
          const value = /^([A-Za-z][A-Za-z0-9_.-]*)\s*=\s*"([^"]*)"(?=\s|$)/.exec(attributes)
          if (!value) return fail('Use literal Dimension values such as framework="react".')
          selectorValue(selector, value[1]!, value[2], fail)
          attributes = attributes.slice(value[0].length).trimStart()
        }
        stack.push({ start, line, branch: { from: offset, to: offset, selector, nested: [] } })
      }
    }
    const unclosed = stack.find((entry) => entry.branch)
    if (unclosed)
      throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", "Close the Markdown When with :::.", {
        source,
        line: unclosed.line,
      })
  }
  if (elements) visit(parseMdx(masked), groups)
  if (directives) visitDirectives()
  if (!groups.length) return
  groups.sort((a, b) => a.from - b.from)
  for (let index = 1; index < groups.length; index++)
    if (groups[index - 1]!.to > groups[index]!.from)
      throw new DocsError(
        "DOCS_CONTEXT_CONTENT_INVALID",
        "Use one condition syntax within a block.",
        {
          source,
        },
      )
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
