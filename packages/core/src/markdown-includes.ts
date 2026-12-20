import { resolveExampleAsset } from "./example-convention.js"
import { codeLineMeta } from "./code-lines.js"
import { initialDocumentState } from "./context.js"
import {
  isComputeArguments,
  bindArguments,
  type DocumentStateDerivations,
  type Arguments,
  type DocumentInputs,
  type DocumentValueReference,
} from "./content-schema.js"
import {
  type Jsx,
  bindingAttributes,
  conditionTest,
  codeSourceAttributes,
  includeArguments,
  includeDimensions,
} from "./markdown-components.js"
import { projectMdx } from "./markdown-mdx-projection.js"
import { mdxNamedValue, parseMdx } from "./markdown-mdx.js"
import {
  documentNode,
  headingSlug,
  parser,
  type DocumentNode,
  type LiveText,
  type Node,
} from "./markdown-renderer.js"
import { type ProjectionLoss, DocsError } from "./model.js"
import { mergeContentScope, contentScope } from "./source-reference.js"
import { type ComponentRegistry } from "./components.js"
import {
  type ValueReference,
  interpolateValues,
  resolveValue,
  parseValueReference,
  valueTokenPattern,
} from "./values.js"
import { rejectUnscopedAccess } from "./markdown-content.js"

/** Discover graph reads using the same syntax tree as projection. Code is literal unless it opts into docs-values. */
export function markdownDependencies(text: string, file: string) {
  const result = { facts: false, includes: false }
  const mdxFile = file.endsWith(".mdx")
  const possibleFacts =
    /\{\{entity[.:]/.test(text) ||
    (mdxFile && /<(?:Value|Reference|APIReference)\b|ref\(\s*["']entity[.:]/.test(text))
  const possibleIncludes = mdxFile && /<Include\b|<CodeBlock\s[^>]*\bsrc\s*=/.test(text)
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
      if (node.name === "Include" || codeSourceAttributes(node)) result.includes = true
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
    if (content.with && !isComputeArguments(content.with))
      throw new DocsError("DOCS_CONTENT_ARGUMENT", "Include props must be JSON.", {
        source: content.source,
      })
    return (
      "<Include" +
      attributes +
      (content.key ? attr("key", content.key) : "") +
      (content.with ? " with={" + JSON.stringify(content.with) + "}" : "") +
      (content.dimensions ? " dimensions={" + JSON.stringify(content.dimensions) + "}" : "") +
      " />"
    )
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
  component?: {
    markdown: string
    source: string
    props?: Record<string, import("./content-schema.js").DocumentProp>
    state?: Arguments
    derivedState?: DocumentStateDerivations
  }
  tree?: ReturnType<typeof parseMdx>
  provenance: import("./model.js").Provenance[]
  reference?: import("./semantic.js").ExternalReference
  references?: readonly import("./semantic.js").ExternalReference[]
  derivedFrom?: string
  dependencies?: readonly string[]
  valueReads?: readonly import("./values.js").ValueObservation[]
  dependencyContext?: import("./semantic.js").Context
  losses?: readonly ProjectionLoss[]
  url?: string
}
export type ResolvePackageInclude = (
  target: PackageInclude & { args?: Arguments; dimensions?: Record<string, string>; line?: number },
  context: Record<string, string>,
  source: string,
) => Promise<IncludedMarkdown>

export type ResolveDocumentInclude = (
  target: {
    ref: string
    section?: string
    args?: Arguments
    line?: number
    key: string
    inputs?: DocumentInputs
    dimensions?: Record<string, string>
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
export type ResolveCodeSource = (
  path: string,
  region: string | undefined,
  at: { source: string; line?: number },
) => Promise<{ text: string; language: string; provenance: import("./model.js").Provenance }>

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
  state?: Arguments,
  inputs?: DocumentInputs,
  sharedKeys?: ReadonlySet<string>,
  data?: ReadonlySet<string>,
  derivedState?: DocumentStateDerivations,
  packageStack: readonly string[] = [],
  resolveCode?: ResolveCodeSource,
) {
  const tree = plainMarkdown ? parser.parse(text) : parseMdx(text)
  const scopes = plainMarkdown ? markdownScopes(text, tree, source) : undefined
  const receipts: IncludedMarkdown[] = []
  let hasLiveValues = false
  function liveReference(
    ref: ValueReference,
    local?: import("./model.js").ContentScope,
  ): DocumentValueReference | undefined {
    if (ref.kind !== "state" && ref.kind !== "props" && ref.kind !== "context") return
    const values = ref.kind === "state" ? state : inputs
    const path = ref.key.split(".")
    if (ref.kind === "context") {
      if (local && Object.hasOwn(local.values, ref.key)) return
      if (sharedKeys?.has(ref.key)) return { kind: ref.kind, key: ref.key, select: ref.select }
      return
    }
    if (!values) return
    const key = Object.hasOwn(values, ref.key) ? ref.key : path.shift()!
    if (!Object.hasOwn(values, key)) return
    const select = [...(key === ref.key ? [] : path), ...(ref.select ? [ref.select] : [])].join(".")
    return { kind: ref.kind, key, ...(select && { select }) }
  }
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
        const location = { source, line: node.position?.start.line }
        if (
          !resolveExampleAsset(components?.get("Example")?.exampleAssets, directive[1]!, location)
        )
          throw new DocsError("DOCS_EXAMPLE_INVALID", "Unknown example: " + directive[1], location)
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
    if (name === "When" && !components?.has(name)) {
      const test = conditionTest(element)
      const ref = typeof test === "string" ? parseValueReference(test) : undefined
      const visible = ref && readValue ? readValue(ref, line, scope?.values) : test
      if (typeof visible !== "boolean")
        throw new DocsError(
          "DOCS_CONTEXT_CONTENT_INVALID",
          "When expects a boolean test or a reference to a boolean value.",
          { source, line },
        )
      const when = ref && liveReference(ref, scope)
      if (when) hasLiveValues = true
      const children = (element.children ?? []).map((child) => bind(child as Node, scope))
      return documentNode({ type: "docsWhen", when, hidden: !visible, children })
    }
    if (readValue && name !== "Include") {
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
      function liveText(text: string): LiveText | undefined {
        if (!state && !inputs && !sharedKeys?.size) return
        const pieces: (string | DocumentValueReference)[] = []
        let cursor = 0
        let reactive = false
        for (const token of text.matchAll(valueTokenPattern(!!data?.size))) {
          const ref = parseValueReference(token[1] ?? token[2] ?? "")
          const offset = token.index
          pieces.push(text.slice(cursor, offset))
          const live = ref && liveReference(ref, scope)
          if (live) {
            reactive = true
            pieces.push(live)
          } else pieces.push(project(token[0]))
          cursor = offset + token[0].length
        }
        if (!reactive) return
        hasLiveValues = true
        pieces.push(text.slice(cursor))
        return pieces
      }
      if (node.type === "text") {
        const live = liveText(node.value)
        node.value = project(node.value)
        if (live) return documentNode({ type: "docsText", children: [node], liveText: live })
      }
      if (node.type === "link" || node.type === "image" || node.type === "definition")
        node.url = project(node.url)
      if (node.type === "code" && /(?:^|\s)docs-values(?:\s|$)/.test(node.meta ?? "")) {
        const live = liveText(node.value)
        node.value = project(node.value)
        if (live) (node.data ??= {}).hProperties = { dataDocsLiveText: JSON.stringify(live) }
      }
      for (const attr of element.attributes ?? []) {
        if (attr.name?.startsWith("bind:")) {
          const ref = typeof attr.value === "string" && parseValueReference(attr.value)
          if (!ref || (ref.kind !== "context" && ref.kind !== "state") || ref.select)
            throw new DocsError(
              "DOCS_VALUE_BINDING",
              "Bind requires a whole writable State or Context key.",
              {
                source,
                line,
              },
            )
          const local = ref.kind === "state"
          if (local) {
            if (derivedState && Object.hasOwn(derivedState, ref.key))
              throw new DocsError("DOCS_VALUE_BINDING", "Derived State is read-only.", {
                source,
                line,
              })
            if (!state || !Object.hasOwn(state, ref.key) || !name || !components?.get(name)?.web)
              throw new DocsError(
                "DOCS_VALUE_BINDING",
                "State binding requires a declared state key and an interactive component.",
                { source, line },
              )
            hasLiveValues = true
          } else authorizeBinding?.(name ?? "", ref.key, line)
          const prop = attr.name.slice(5)
          if (!element.bindings) {
            element.bindings = {}
            Object.setPrototypeOf(element.bindings, null)
          }
          const bindings = element.bindings
          bindings[prop] = { key: ref.key, writable: true, ...(local && { scope: "state" }) }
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
        const live = reference.kind !== "context" && liveReference(reference, scope)
        if (live && attr.name && name && components?.get(name)?.web) {
          hasLiveValues = true
          const bindings = (element.bindings ??= {})
          Object.setPrototypeOf(bindings, null)
          bindings[attr.name] = {
            key: live.key,
            select: live.select,
            scope: live.kind,
            writable: false,
          }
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
      const valueText = (value: string) => {
        if (props.format === "code" && value !== "")
          return { type: "inlineCode" as const, value: value.replace(/\r\n|[\r\n]/g, " ") }
        return { type: "text" as const, value }
      }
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
        const child = valueText(String(output))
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
            children: [valueText(fact.text)],
          }
        : valueText(fact.text)
      return (
        element.type === "mdxJsxFlowElement" ? { type: "paragraph", children: [child] } : child
      ) as Node
    }
    if ("children" in node && Array.isArray(node.children))
      node.children = node.children.map((child) => bind(child, scope)) as typeof node.children
    return node
  }
  tree.children = tree.children.map((node) => bind(node) as typeof node)
  const instances = new Set<string>()
  async function expand(node: Node): Promise<Node[]> {
    const element = node as Jsx
    if (
      element.type === "mdxJsxFlowElement" &&
      element.name === "CodeBlock" &&
      !components?.has("CodeBlock") &&
      element.attributes?.some((attribute) => attribute.name === "src")
    ) {
      const at = { source, line: node.position?.start.line }
      const props = codeSourceAttributes(element)
      if (!props || !resolveCode)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Expected a captured CodeBlock src with optional region, language or line settings and no children.",
          at,
        )
      const resolved = await resolveCode(props.src!, props.region, at)
      receipts.push({ markdown: "", provenance: [resolved.provenance] })
      return [
        {
          type: "code",
          lang: props.language ?? resolved.language,
          value: resolved.text,
          meta: codeLineMeta(props) || undefined,
          position: node.position,
        },
      ]
    }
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
    const forwarded: Record<string, DocumentValueReference> = {}
    Object.setPrototypeOf(forwarded, null)
    const args = includeArguments(element, (token, path) => {
      const ref = parseValueReference(token)
      if (!ref || !readValue)
        throw new DocsError("DOCS_VALUE_REFERENCE", "Unknown Include value reference " + token, at)
      const live = liveReference(ref)
      if (live) {
        if (path.length !== 1)
          throw new DocsError(
            "DOCS_CONTENT_ARGUMENT",
            "Bind a whole Include prop to a live value.",
            at,
          )
        forwarded[path[0]!] = live
        hasLiveValues = true
      }
      return readValue(ref, at.line)
    })
    if (!args || !isComputeArguments(args))
      throw new DocsError(
        "DOCS_CONTENT_ARGUMENT",
        "Include with expects a JSON object with optional ref() values.",
        at,
      )
    const dimensions = includeDimensions(element)
    if (!dimensions)
      throw new DocsError(
        "DOCS_CONTENT_ARGUMENT",
        "Include dimensions expects a literal object of dimension names and string values.",
        at,
      )
    const pins = Object.keys(dimensions).length ? dimensions : undefined
    if (pins && props?.src)
      throw new DocsError(
        "DOCS_CONTENT_ARGUMENT",
        "Use ref to select Include dimensions; src names a literal file.",
        at,
      )
    const selected = pins ? { ...context, ...pins } : context
    const passed = Object.keys(args).length ? args : undefined
    const key = props?.key ?? "line-" + at.line + "-" + node.position?.start.column
    if (props?.key !== undefined && !/^[\w-]+$/.test(props.key))
      throw new DocsError(
        "DOCS_CONTENT_REFERENCE",
        "Include key must contain only letters, digits, underscores or hyphens.",
        at,
      )
    if (instances.has(key))
      throw new DocsError("DOCS_CONTENT_REFERENCE", "Duplicate Include key " + key + ".", at)
    instances.add(key)
    let result: IncludedMarkdown
    const target = props?.src ?? props?.ref
    if (target) {
      if (!resolveDocument)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "This host cannot compose local document references.",
          at,
        )
      const [reference, section, ...extra] = target.split("#")
      if (!reference || extra.length || (section !== undefined && (!section || props?.section)))
        throw new DocsError("DOCS_CONTENT_REFERENCE", "Invalid Include target " + target, at)
      result = await resolveDocument(
        {
          ref: reference,
          section: props?.section ?? section,
          args: passed,
          line: at.line,
          key,
          inputs: Object.keys(forwarded).length ? forwarded : undefined,
          dimensions: pins,
        },
        selected,
        source,
      )
    } else if (props?.package) {
      if (!resolve)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Declare the package and its publication pin in packageIncludes.",
          at,
        )
      const packageExport = props.package + "/" + props.export
      if (packageStack.includes(packageExport))
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Package Include cycle: " + [...packageStack, packageExport].join(" → "),
          at,
        )
      result = await resolve(
        {
          package: props.package,
          export: props.export,
          args: passed,
          dimensions: pins,
          line: at.line,
        },
        selected,
        source,
      )
      if (result.component) {
        const component = result.component
        const parameters = bindArguments(
          props.package + "/" + props.export,
          component.props,
          passed,
          at,
        )
        const state = initialDocumentState(component.state, component.derivedState)
        const compiled = await prepareIncludes(
          component.markdown,
          props.package + "/" + component.source,
          level,
          selected,
          resolve,
          undefined,
          undefined,
          components,
          (ref, line) => resolveValue(ref, { props: parameters, state }, { source, line }).value,
          false,
          authorizeBinding,
          state,
          Object.keys(forwarded).length ? forwarded : undefined,
          undefined,
          undefined,
          component.derivedState,
          [...packageStack, packageExport],
        )
        result.tree = compiled.tree
        for (const receipt of compiled.receipts) {
          result.provenance.push(...receipt.provenance)
          result.references = [...(result.references ?? []), ...(receipt.references ?? [])]
          result.losses = [...(result.losses ?? []), ...(receipt.losses ?? [])]
        }
      } else if (passed) {
        throw new DocsError(
          "DOCS_CONTENT_ARGUMENT",
          "This package export has no document component contract.",
          at,
        )
      }
    } else
      throw new DocsError(
        "DOCS_CONTENT_REFERENCE",
        "Include expects literal src or ref with optional section, or package and export.",
        at,
      )
    rejectUnscopedAccess(result.markdown, source)
    const included = result.tree ?? parser.parse(result.markdown)
    type Heading = Extract<Node, { type: "heading" }>
    const headings: Heading[] = []
    function prepare(node: Node) {
      if (node.type === "heading") headings.push(node)
      else if ("children" in node) node.children.forEach(prepare)
      if ((node as { type: string }).type === "docsScope") {
        const frame = node as unknown as DocumentNode
        frame.instance = frame.instance ? key + "--" + frame.instance : key
      }
    }
    included.children.forEach(prepare)
    const shift = Math.max(0, level + 1 - Math.min(...headings.map((h) => h.depth)))
    const anchors = new Map<string, string>()
    const ids = new Set<string>()
    const prefixHeadings =
      props?.key !== undefined || passed !== undefined || target?.startsWith(".")
    function label(node: Node): string {
      if (node.type === "text" || node.type === "inlineCode") return node.value
      if (node.type === "image" || node.type === "imageReference") return node.alt ?? ""
      return "children" in node ? node.children.map(label).join("") : ""
    }
    for (const h of headings) {
      if (h.depth + shift > 6)
        throw new DocsError(
          "DOCS_FRAGMENT_HEADING",
          "The included heading hierarchy exceeds six levels here.",
          at,
        )
      h.depth = (h.depth + shift) as typeof h.depth
      if (prefixHeadings) {
        const last = h.children.at(-1)
        const explicit = last?.type === "text" && /\s*\[#([\p{L}\p{N}_-]+)\]\s*$/u.exec(last.value)
        if (explicit && last?.type === "text") last.value = last.value.slice(0, explicit.index)
        const base = explicit ? explicit[1]! : headingSlug(label(h))
        if (!base) continue
        let id = base
        for (let suffix = 1; ids.has(id); suffix++) id = base + "-" + suffix
        ids.add(id)
        const scoped = key + "--" + id
        anchors.set(id, scoped)
        h.children.push({ type: "text", value: " [#" + scoped + "]" })
      }
    }
    function scope(child: {
      type: string
      identifier?: string
      label?: string | null
      url?: string
      children?: unknown[]
      content?: unknown[]
    }) {
      if (child.identifier) {
        child.identifier = "include-" + key + "-" + child.identifier
        child.label = child.identifier
      }
      const anchor = child.url?.startsWith("#") && anchors.get(child.url.slice(1))
      if (anchor) child.url = "#" + anchor
      else if (child.url && !/^[a-z][a-z0-9+.-]*:/i.test(child.url)) {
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
      child.content?.forEach((item) => scope(item as typeof child))
    }
    included.children.forEach(scope)
    receipts.push(result)
    return included.children
  }
  const blocks: typeof tree.children = []
  for (const node of tree.children) blocks.push(...((await expand(node)) as typeof blocks))
  tree.children = hasLiveValues
    ? [
        documentNode({
          type: "docsScope",
          state:
            state &&
            Object.fromEntries(
              Object.entries(state).filter(
                ([key]) => !derivedState || !Object.hasOwn(derivedState, key),
              ),
            ),
          derivedState,
          inputs,
          children: blocks,
        }) as (typeof blocks)[number],
      ]
    : blocks
  return { tree, receipts }
}
