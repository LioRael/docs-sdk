import { isComputeArguments } from "./content-schema.js"
import { type Jsx, bindingAttributes, includeParameters } from "./markdown-components.js"
import { projectMdx } from "./markdown-mdx-projection.js"
import { mdxNamedValue, parseMdx } from "./markdown-mdx.js"
import { parser, type Node } from "./markdown-renderer.js"
import { type ProjectionLoss, DocsError } from "./model.js"
import { mergeContentScope, contentScope } from "./source-reference.js"
import { type ComponentRegistry } from "./components.js"
import { type ValueReference, interpolateValues, parseValueReference } from "./values.js"
import { rejectUnscopedAccess } from "./markdown-content.js"

/** Discover graph reads using the same syntax tree as projection. Code is literal unless it opts into docs-values. */
export function markdownDependencies(text: string, file: string) {
  const result = { facts: false, includes: false }
  const mdxFile = file.endsWith(".mdx")
  const possibleFacts =
    /\{\{entity[.:]/.test(text) ||
    (mdxFile && /<(?:Value|Reference|APIReference)\b|ref\(\s*["']entity[.:]/.test(text))
  const possibleIncludes = mdxFile && /<Include\b/.test(text)
  if (!possibleFacts && !possibleIncludes) return result
  // Native inputs have their own structured compiler; keep their earlier conservative dependency handling.
  if (!mdxFile && !file.endsWith(".md")) return { facts: possibleFacts, includes: false }
  const token = (value: string | undefined) =>
    typeof value === "string" && /\{\{entity[.:]/.test(value)
  function visit(node: Jsx & { meta?: string | null; url?: string }) {
    if (
      node.type === "text" ||
      (node.type === "code" && /(?:^|\s)docs-values(?:\s|$)/.test(node.meta ?? ""))
    ) {
      if (token(node.value)) result.facts = true
    }
    if (token(node.url)) result.facts = true
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      if (node.name === "Include") result.includes = true
      if (node.name === "Value" || node.name === "Reference" || node.name === "APIReference")
        result.facts = true
      for (const attribute of node.attributes ?? []) {
        const expression = attribute.value as { type?: string; value?: string } | undefined
        if (
          expression?.type === "mdxJsxAttributeValueExpression" &&
          /^\s*ref\(\s*["']entity[.:]/.test(expression.value ?? "")
        )
          result.facts = true
      }
    }
    for (const child of node.children ?? []) visit(child as Jsx)
  }
  try {
    visit((mdxFile ? parseMdx(text) : parser.parse(text)) as Jsx)
  } catch {
    // Let the normal compiler report malformed syntax at its original source location.
    return { facts: possibleFacts, includes: possibleIncludes }
  }
  return result
}
/** Typed template content follows the same literal-attribute path as authored MDX. */
export function bindingMarkup(content: import("./model.js").SemanticContent) {
  const attr = (key: string, value: string) =>
    " " +
    key +
    '="' +
    value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;") +
    '"'
  if ("include" in content) {
    const target = content.include
    const attributes =
      "package" in target
        ? attr("package", target.package) + attr("export", target.export)
        : attr("ref", target.scope + "/" + target.id) +
          (target.section ? attr("section", target.section) : "")
    return "<Include" + attributes + " />"
  }
  const { entity, select, factRevision } = content.reference
  const pin = factRevision === undefined ? "" : attr("factRevision", factRevision)
  return select === undefined
    ? "<Reference" + attr("entity", entity) + pin + " />"
    : "<Value" + attr("ref", entity) + attr("select", select) + pin + " />"
}
export interface PackageInclude {
  package: string
  export: string
}
export interface IncludedMarkdown {
  /** A consuming host may mount an upstream route at a different local placement. */
  mountLink?: (href: string) => string | undefined
  markdown: string
  provenance: import("./model.js").Provenance[]
  reference?: import("./semantic.js").ExternalReference
  references?: readonly import("./semantic.js").ExternalReference[]
  derivedFrom?: string
  dependencyContext?: import("./semantic.js").Context
  losses?: readonly ProjectionLoss[]
  url?: string
}
export type ResolvePackageInclude = (
  target: PackageInclude,
  context: Record<string, string>,
  source: string,
) => Promise<IncludedMarkdown>

export type ResolveDocumentInclude = (
  target: ({ ref: string } | { src: string }) & {
    section?: string
    params?: Readonly<Record<string, import("./content-schema.js").JsonValue>>
  },
  context: Record<string, string>,
  source: string,
) => Promise<IncludedMarkdown>

export type ResolveMdxFact = (
  entity: string,
  selector: string | undefined,
  pin: string | undefined,
  context: Record<string, string>,
  source: string,
) => {
  entity: string
  text: string
  url?: string
  provenance: IncludedMarkdown["provenance"]
  reference?: IncludedMarkdown["reference"]
  context?: IncludedMarkdown["dependencyContext"]
}

/** Resolve complete block elements from the MDX tree. Published text enters as ordinary Markdown. */
/** Recognize scope delimiters only in ordinary top-level Markdown paragraphs. Code and quoted examples stay literal. */
function markdownScopes(text: string, tree: ReturnType<typeof parser.parse>, source: string) {
  type Scope = import("./model.js").ContentScope
  const scopes = new WeakMap<object, Scope>()
  if (!/^:::scope[ \t]/m.test(text)) return scopes
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const markers = new Set<number>()
  for (const node of tree.children)
    if (node.type === "paragraph" && node.position) {
      for (const part of node.children)
        if (part.type === "text" && part.position)
          for (let line = part.position.start.line; line <= part.position.end.line; line++)
            if (/^:::(?:scope[ \t]|example[ \t]|[ \t]*(?:\r?\n)?$)/.test(lines[line - 1]!))
              markers.add(line - 1)
    }
  const output: typeof tree.children = []
  const stack: Scope[] = []
  let start = 0,
    byteOffset = 0,
    expectClose = false
  function flush(end: number) {
    if (start >= end) return
    const segment = lines.slice(start, end).join("")
    const block = parser.parse(segment)
    function relocate(node: { position?: Node["position"]; children?: unknown }) {
      if (node.position)
        for (const point of [node.position.start, node.position.end]) {
          point.line += start
          if (point.offset !== undefined) point.offset += byteOffset
        }
      if (Array.isArray(node.children)) node.children.forEach(relocate)
    }
    for (const node of block.children) {
      relocate(node)
      if (stack.length) scopes.set(node, stack.at(-1)!)
      output.push(node)
    }
    byteOffset += segment.length
  }
  for (const index of markers) {
    const marker = lines[index]!.trimEnd()
    if (marker.startsWith(":::example")) {
      expectClose = true
      continue
    }
    if (marker === ":::" && expectClose) {
      expectClose = false
      continue
    }
    if (marker === ":::" && !stack.length) continue
    flush(index)
    if (marker === ":::") stack.pop()
    else {
      const values: Record<string, string> = {}
      Object.setPrototypeOf(values, null)
      let locked: string[] | undefined
      let rest = marker.slice(8).trim()
      while (rest) {
        const pair = /^([a-zA-Z][\w.-]*)=("(?:[^"\\]|\\.)*")(?:\s+|$)/.exec(rest)
        if (!pair)
          throw new DocsError("DOCS_CONTEXT_SCOPE", "Expected quoted scope fields.", {
            source,
            line: index + 1,
          })
        const field = pair[1]!
        let value: string
        try {
          const decoded: unknown = JSON.parse(pair[2]!)
          if (typeof decoded !== "string") throw new TypeError("Expected a JSON string.")
          value = decoded
        } catch {
          throw new DocsError("DOCS_CONTEXT_SCOPE", "Invalid quoted scope value.", {
            source,
            line: index + 1,
          })
        }
        if (field === "locked")
          locked = value
            .split(",")
            .map((key) => key.trim())
            .filter(Boolean)
        else values[field] = value
        rest = rest.slice(pair[0].length)
      }
      try {
        stack.push(mergeContentScope(stack.at(-1), contentScope(values, locked)))
      } catch (error) {
        if (error instanceof DocsError)
          throw new DocsError(error.code, error.message, {
            ...error.location,
            source,
            line: index + 1,
          })
        throw error
      }
    }
    start = index + 1
    byteOffset += lines[index]!.length
  }
  if (stack.length)
    throw new DocsError("DOCS_CONTEXT_SCOPE", "Unclosed Markdown context scope.", {
      source,
      line: lines.length,
    })
  flush(lines.length)
  tree.children = output
  return scopes
}
export async function prepareIncludes(
  text: string,
  source: string,
  level: number,
  context: Record<string, string>,
  resolve?: ResolvePackageInclude,
  resolveDocument?: ResolveDocumentInclude,
  resolveFact?: ResolveMdxFact,
  components?: ComponentRegistry,
  readValue?: (
    ref: ValueReference,
    line?: number,
    context?: Record<string, string>,
  ) => import("./content-schema.js").JsonValue,
  plainMarkdown = false,
  authorizeBinding?: (component: string, key: string, line?: number) => void,
) {
  const tree = plainMarkdown ? parser.parse(text) : parseMdx(text)
  const scopes = plainMarkdown ? markdownScopes(text, tree, source) : undefined
  const receipts: IncludedMarkdown[] = []
  function bind(node: Node, inherited?: import("./model.js").ContentScope): Node {
    const scope = scopes?.get(node) ?? inherited
    const element = node as Jsx
    if (
      plainMarkdown &&
      node.type === "paragraph" &&
      node.children.length === 1 &&
      node.children[0]?.type === "text"
    ) {
      const directive = /^:::example[ \t]+([^\s]+)[ \t]*\n:::[ \t]*$/.exec(node.children[0].value)
      if (directive) {
        if (!components?.get("Example")?.exampleAssets?.has(directive[1]!))
          throw new DocsError("DOCS_EXAMPLE_INVALID", "Unknown example: " + directive[1], {
            source,
            line: node.position?.start.line,
          })
        const synthetic = {
          type: "mdxJsxFlowElement",
          name: "Example",
          attributes: [
            { type: "mdxJsxAttribute", name: "ref", value: directive[1] },
            ...(scope
              ? [
                  {
                    type: "mdxJsxAttribute",
                    name: "context",
                    value: {
                      type: "mdxJsxAttributeValueExpression",
                      value: JSON.stringify(scope.values),
                    },
                  },
                  {
                    type: "mdxJsxAttribute",
                    name: "locked",
                    value: {
                      type: "mdxJsxAttributeValueExpression",
                      value: JSON.stringify(scope.locked ?? []),
                    },
                  },
                ]
              : []),
          ],
          children: [],
          position: node.position,
        }
        return projectMdx(synthetic as Node, source, undefined, undefined, components)
      }
    }
    const name = element.name
    const line = node.position?.start.line
    if (readValue) {
      if (element.type === "mdxTextExpression" || element.type === "mdxFlowExpression") {
        const key = mdxNamedValue(element.value ?? "")
        if (key) {
          const value = interpolateValues(
            "{{" + key + "}}",
            (ref) => readValue(ref, line, scope?.values),
            { source, line },
          )
          const text = { type: "text" as const, value, position: node.position }
          return element.type === "mdxTextExpression"
            ? text
            : { type: "paragraph", children: [text], position: node.position }
        }
      }
      const project = (text: string) =>
        interpolateValues(text, (ref) => readValue(ref, line, scope?.values), { source, line })
      if (node.type === "text") node.value = project(node.value)
      if (node.type === "link" || node.type === "image" || node.type === "definition")
        node.url = project(node.url)
      if (node.type === "code" && /(?:^|\s)docs-values(?:\s|$)/.test(node.meta ?? ""))
        node.value = project(node.value)
      for (const attr of element.attributes ?? []) {
        if (attr.name?.startsWith("bind:")) {
          const ref = typeof attr.value === "string" && parseValueReference(attr.value)
          if (!ref || ref.kind !== "context" || ref.select)
            throw new DocsError("DOCS_VALUE_BINDING", "Bind requires a writable context key.", {
              source,
              line,
            })
          authorizeBinding?.(name ?? "", ref.key, line)
          const prop = attr.name.slice(5)
          if (!element.bindings) {
            element.bindings = {}
            Object.setPrototypeOf(element.bindings, null)
          }
          const bindings = element.bindings
          bindings[prop] = { key: ref.key, writable: true }
          attr.name = prop
          attr.value = {
            type: "mdxJsxAttributeValueExpression",
            value: JSON.stringify(readValue(ref, line)),
          }
          continue
        }
        const expression = attr.value as { type?: string; value?: string } | undefined
        if (
          expression?.type !== "mdxJsxAttributeValueExpression" ||
          typeof expression.value !== "string"
        )
          continue
        const literal = /^ref\(\s*("(?:[^"\\]|\\.)*")\s*(?:,\s*([\s\S]+?))?\s*\)$/.exec(
          expression.value.trim(),
        )
        if (!literal) continue
        let reference = parseValueReference(JSON.parse(literal[1]!))
        if (!reference)
          throw new DocsError(
            "DOCS_VALUE_REFERENCE",
            "Invalid value expression " + expression.value,
            { source, line },
          )
        if (literal[2] !== undefined) {
          if (reference.kind !== "compute" || reference.args !== undefined)
            throw new DocsError(
              "DOCS_VALUE_REFERENCE",
              "Only a compute reference accepts JSON arguments.",
              { source, line },
            )
          try {
            const args: unknown = JSON.parse(literal[2])
            if (!isComputeArguments(args))
              throw new TypeError("Expected JSON computation arguments.")
            reference = { ...reference, args }
          } catch {
            throw new DocsError(
              "DOCS_VALUE_REFERENCE",
              "Expected literal JSON computation arguments.",
              { source, line },
            )
          }
        }
        if (reference.kind === "context" && !reference.select && attr.name)
          (element.bindings ??= Object.create(null))[attr.name] = {
            key: reference.key,
            writable: false,
          }
        expression.value = JSON.stringify(readValue(reference, line))
      }
    }
    if (
      name &&
      !components?.has(name) &&
      (name === "Reference" || name === "APIReference" || name === "Value") &&
      element.type.startsWith("mdxJsx")
    ) {
      const props = bindingAttributes(element)
      const key = name === "Value" ? "ref" : "entity"
      if (!props)
        throw new DocsError("DOCS_CONTENT_REFERENCE", "Expected literal " + name + " attributes.", {
          source,
          line: node.position?.start.line,
        })
      let reference = name === "Value" && parseValueReference(props[key]!)
      if (props.args !== undefined) {
        if (
          !reference ||
          reference.kind !== "compute" ||
          reference.args !== undefined ||
          props.factRevision !== undefined
        )
          throw new DocsError(
            "DOCS_VALUE_REFERENCE",
            "Expected args on a registered compute reference.",
            { source, line },
          )
        try {
          const args: unknown = JSON.parse(props.args)
          if (!isComputeArguments(args)) throw new TypeError("Expected JSON computation arguments.")
          reference = { ...reference, args }
        } catch {
          throw new DocsError("DOCS_VALUE_REFERENCE", "Expected JSON computation arguments.", {
            source,
            line,
          })
        }
      }
      if (name === "Value" && props[key]?.startsWith("compute(") && !reference)
        throw new DocsError("DOCS_VALUE_REFERENCE", "Invalid computation reference.", {
          source,
          line,
        })
      if (reference && readValue && props.factRevision === undefined) {
        const output = readValue(
          props.select === undefined ? reference : { ...reference, select: props.select },
          line,
        )
        if (output !== null && typeof output === "object")
          throw new DocsError("DOCS_VALUE_TYPE", "Select a scalar field for text.", {
            source,
            line,
          })
        const child = { type: "text", value: String(output) }
        return (
          element.type === "mdxJsxFlowElement" ? { type: "paragraph", children: [child] } : child
        ) as Node
      }
      if (!resolveFact)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "This host cannot resolve " + props[key] + ".",
          { source, line: node.position?.start.line },
        )
      const fact = resolveFact(
        props[key],
        name === "Value" ? (props.select ?? "") : undefined,
        props.factRevision,
        context,
        source,
      )
      receipts.push({
        markdown: "",
        provenance: fact.provenance,
        ...(fact.reference
          ? { reference: fact.reference }
          : {
              derivedFrom: fact.entity,
              ...(fact.context && { dependencyContext: fact.context }),
            }),
      })
      const child = fact.url
        ? {
            type: "link" as const,
            url: fact.url,
            children: [{ type: "text" as const, value: fact.text }],
          }
        : { type: "text" as const, value: fact.text }
      return (
        element.type === "mdxJsxFlowElement" ? { type: "paragraph", children: [child] } : child
      ) as Node
    }
    if ("children" in node && Array.isArray(node.children))
      node.children = node.children.map((child) => bind(child, scope)) as typeof node.children
    return node
  }
  tree.children = tree.children.map((node) => bind(node) as typeof node)
  async function expand(node: Node): Promise<Node[]> {
    const element = node as Jsx
    if (
      element.type !== "mdxJsxFlowElement" ||
      element.name !== "Include" ||
      components?.has("Include")
    ) {
      if ("children" in node && Array.isArray(node.children)) {
        const children: Node[] = []
        for (const child of node.children) children.push(...(await expand(child)))
        node.children = children as typeof node.children
      }
      return [node]
    }
    const at = { source, line: node.position?.start.line }
    const props = bindingAttributes(element)
    let result: IncludedMarkdown
    if (props?.ref || props?.src) {
      if (!resolveDocument)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "This host cannot compose local document references.",
          at,
        )
      const target = props.ref ? { ref: props.ref } : { src: props.src! }
      result = await resolveDocument(
        { ...target, section: props.section, params: includeParameters(element) },
        context,
        source,
      )
    } else if (props?.package) {
      if (!resolve)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Declare the package and its publication pin in packageIncludes.",
          at,
        )
      result = await resolve({ package: props.package, export: props.export }, context, source)
    } else
      throw new DocsError(
        "DOCS_CONTENT_REFERENCE",
        "Include expects a literal ref or relative src, with optional section, or package and export.",
        at,
      )
    rejectUnscopedAccess(result.markdown, source)
    const included = parser.parse(result.markdown)
    const headings = included.children.filter((child) => child.type === "heading")
    const shift = Math.max(0, level + 1 - Math.min(...headings.map((h) => h.depth)))
    for (const h of headings) {
      if (h.depth + shift > 6)
        throw new DocsError(
          "DOCS_FRAGMENT_HEADING",
          "The included heading hierarchy exceeds six levels here.",
          at,
        )
      h.depth = (h.depth + shift) as typeof h.depth
    }
    function scope(child: {
      type: string
      identifier?: string
      label?: string | null
      url?: string
      children?: unknown[]
    }) {
      if (child.identifier) {
        child.identifier = "include-" + receipts.length + "-" + child.identifier
        child.label = child.identifier
      }
      if (child.url && !/^[a-z][a-z0-9+.-]*:/i.test(child.url)) {
        const mounted = result.mountLink?.(child.url)
        if (mounted !== undefined) child.url = mounted
        else {
          if (!result.url)
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              "Configure the upstream site URL to resolve included links.",
              at,
            )
          const url = new URL(child.url, new URL(result.url, "https://docs.invalid"))
          child.url =
            result.url.startsWith("/") && url.origin === "https://docs.invalid"
              ? url.pathname + url.search + url.hash
              : url.href
        }
      }
      child.children?.forEach((item) => scope(item as typeof child))
    }
    included.children.forEach(scope)
    receipts.push(result)
    return included.children
  }
  const blocks: typeof tree.children = []
  for (const node of tree.children) blocks.push(...((await expand(node)) as typeof blocks))
  tree.children = blocks
  return { tree, receipts }
}
