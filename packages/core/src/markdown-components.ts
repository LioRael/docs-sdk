import { codeLineMeta, validCodeLineAttribute } from "./code-lines.js"
import type { JsonValue } from "./content-schema.js"
import { type Node, type Block, type PropBindings } from "./markdown-renderer.js"
import { codeTitle } from "./markdown-parser.js"
import { packageInstallCommands } from "./package-install.js"
import { type MediaBlock, isMediaBlock, record } from "./content-schema.js"
export { codeTitle } from "./markdown-parser.js"

export function isBlock(node: Node): node is Block {
  return [
    "blockquote",
    "code",
    "definition",
    "footnoteDefinition",
    "heading",
    "html",
    "list",
    "paragraph",
    "table",
    "thematicBreak",
  ].includes(node.type)
}

export type Jsx = {
  bindings?: PropBindings
  type: string
  name?: string | null
  attributes?: { type: string; name?: string; value?: unknown; position?: Node["position"] }[]
  children?: Jsx[]
  position?: Node["position"]
  lang?: string | null
  meta?: string | null
  value?: string
}
export const calloutTypes = {
  info: "note",
  note: "note",
  warn: "warning",
  warning: "warning",
  error: "danger",
  danger: "danger",
  success: "tip",
  tip: "tip",
  idea: "tip",
  important: "important",
} as const

const calloutLabels = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  danger: "Danger",
}

export function calloutLabel(type: keyof typeof calloutTypes) {
  return calloutLabels[calloutTypes[type]]
}

/** String attributes of an element, or null when any attribute is an expression or spread. */
export function attributes(node: Pick<Jsx, "attributes">) {
  const values: Record<string, string> = {}
  for (const attribute of node.attributes ?? []) {
    if (
      attribute.type !== "mdxJsxAttribute" ||
      typeof attribute.value !== "string" ||
      !attribute.name
    )
      return null
    values[attribute.name] = attribute.value
  }
  return values
}
/** Shape shared by MDX inspection, literal edits and compile-time resolution. */
export function bindingAttributes(node: Jsx) {
  if (node.children?.length) return null
  const attrs = node.attributes?.filter(
    (attribute) =>
      node.name !== "Include" || (attribute.name !== "with" && attribute.name !== "dimensions"),
  )
  const props = attributes({ attributes: attrs })
  if (!props || Object.keys(props).length !== attrs?.length) return null
  const only = (...names: string[]) => Object.keys(props).every((key) => names.includes(key))
  if (
    node.name === "Value" &&
    props.ref &&
    only("ref", "select", "factRevision", "args", "format") &&
    (props.format === undefined || props.format === "code")
  )
    return props
  if (
    node.name === "APIReference" &&
    props.entity?.startsWith("api:") &&
    only("entity", "factRevision")
  )
    return props
  if (node.name === "Reference" && props.entity && only("entity", "factRevision")) return props
  if (
    node.name === "Include" &&
    node.type === "mdxJsxFlowElement" &&
    (((props.ref || props.src) &&
      !(props.ref && props.src) &&
      only("src", "ref", "section", "key") &&
      (props.section === undefined || props.section)) ||
      (props.package && props.export && only("package", "export", "key")))
  )
    return props
  return null
}
export const blank = (node: Jsx) => node.type === "text" && !node.value?.trim()
/**
 * The items (Step or Tab) a child of their container holds: a block element, or one-line elements the parser joined
 * into a paragraph when they sit on adjacent lines. Null when the child holds anything else.
 */
export function itemsOf(node: Jsx, name: string): Jsx[] | null {
  if (node.type === "mdxJsxFlowElement" && node.name === name) return [node]
  if (node.type !== "paragraph") return null
  const inline = (node.children ?? []).filter((child) => !blank(child))
  return inline.length &&
    inline.every((child) => child.type === "mdxJsxTextElement" && child.name === name)
    ? inline
    : null
}
export const stepsOf = (node: Jsx) => itemsOf(node, "Step")

/** A Tabs `items` attribute, accepted only as a literal array of strings; undefined when absent. */
function tabItems(node: Jsx): string[] | null | undefined {
  const attribute = node.attributes?.find((item) => item.name === "items")
  if (!attribute) return undefined
  const expression = attributeExpression(attribute)
  if (expression?.type !== "ArrayExpression" || !Array.isArray(expression.elements)) return null
  const labels = expression.elements.map((element: unknown) =>
    record(element) && element.type === "Literal" ? element.value : undefined,
  )
  return labels.every((label): label is string => typeof label === "string") ? labels : null
}
/** A Tab's label: its value or title. */
export function tabLabel(node: Jsx, fallback?: string) {
  const values = attributes(node)
  if (!values || Object.keys(values).some((key) => key !== "value" && key !== "title")) return null
  return values.title ?? values.value ?? fallback ?? null
}

/** Built-in semantic components. Content may use them without imports. */
export const semanticComponents = [
  "Callout",
  "Steps",
  "Step",
  "Tabs",
  "Tab",
  "CodeGroup",
  "PackageInstall",
  "Changelog",
  "Release",
  "Cards",
  "Card",
  "Accordions",
  "Accordion",
  "Files",
  "Folder",
  "File",
  "TypeTable",
  "Audio",
  "Video",
] as const

/**
 * The semantic components every target can express. Callout takes an optional type (note, warning, danger, tip, important and
 * their Fumadocs spellings) and title; Steps holds only Step children. Compilation and inspectMdx share this rule.
 */
export function supported(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement") return false
  const values = attributes(node)
  if (!values) return false
  if (node.name === "Callout")
    return (
      Object.keys(values).every((key) => key === "title" || key === "type") &&
      (values.type === undefined || Object.hasOwn(calloutTypes, values.type))
    )
  if (node.name === "Steps")
    return (
      Object.keys(values).length === 0 &&
      (node.children ?? []).every(
        (child) =>
          blank(child) ||
          (stepsOf(child)?.every(
            (step) => Object.keys(attributes(step) ?? { x: 1 }).length === 0,
          ) ??
            false),
      )
    )
  return false
}
/** A Card needs a title and may link (`href`) and describe itself (`description`); other attributes are refused. */
function cardOk(node: Jsx) {
  const values = attributes(node)
  return (
    !!values?.title &&
    Object.keys(values).every((key) => key === "title" || key === "href" || key === "description")
  )
}
function accordionOk(node: Jsx) {
  const values = attributes(node)
  return (
    !!values?.title &&
    Object.keys(values).every((key) => key === "title" || key === "id" || key === "value")
  )
}
function releaseOk(node: Jsx) {
  const values = attributes(node)
  if (
    !values?.version?.trim() ||
    node.attributes?.length !== 2 ||
    !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(values.date ?? "")
  )
    return false
  const instant = Date.parse(values.date + "T00:00:00Z")
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === values.date
}

const lists = {
  Changelog: { item: "Release", attributes: [], ok: releaseOk },
  Cards: { item: "Card", attributes: [] as string[], ok: cardOk },
  Accordions: { item: "Accordion", attributes: ["type"], ok: accordionOk },
} as const
export function supportedList(node: Jsx): (typeof lists)[keyof typeof lists] | undefined {
  if (node.type !== "mdxJsxFlowElement" || !node.name || !Object.hasOwn(lists, node.name))
    return undefined
  const list = lists[node.name as keyof typeof lists]
  const values = attributes(node)
  if (
    !values ||
    Object.keys(values).some((key) => !(list.attributes as readonly string[]).includes(key))
  )
    return undefined
  if (
    list.item === "Accordion" &&
    values.type !== undefined &&
    values.type !== "single" &&
    values.type !== "multiple"
  )
    return undefined
  const ok = (node.children ?? []).every(
    (child) => blank(child) || (itemsOf(child, list.item)?.every(list.ok) ?? false),
  )
  return ok ? list : undefined
}

/**
 * The Folder and File elements among some children, looking through paragraphs that join one-line elements; null when
 * anything else is there. Children of an inline element are inline already.
 */
export function treeEntries(children: Jsx[] | undefined): Jsx[] | null {
  const entries: Jsx[] = []
  for (const child of children ?? []) {
    if (blank(child)) continue
    if (
      (child.type === "mdxJsxFlowElement" || child.type === "mdxJsxTextElement") &&
      (child.name === "Folder" || child.name === "File")
    )
      entries.push(child)
    else if (child.type === "paragraph") {
      const inner = treeEntries(child.children)
      if (!inner) return null
      entries.push(...inner)
    } else return null
  }
  return entries
}
/** A File has a name; a Folder has a name, may be `defaultOpen` (a display hint), and holds Folders and Files. */
function treeEntryOk(node: Jsx): boolean {
  const named = (node.attributes ?? []).every(
    (attribute) =>
      attribute.type === "mdxJsxAttribute" &&
      ((attribute.name === "name" && typeof attribute.value === "string" && !!attribute.value) ||
        (node.name === "Folder" &&
          attribute.name === "defaultOpen" &&
          (attribute.value === null || attribute.value === "true" || attribute.value === "false"))),
  )
  if (!named || !node.attributes?.some((attribute) => attribute.name === "name")) return false
  if (node.name === "File") return treeEntries(node.children)?.length === 0
  return treeEntries(node.children)?.every(treeEntryOk) ?? false
}
export const supportedFiles = (node: Jsx) =>
  node.type === "mdxJsxFlowElement" &&
  node.name === "Files" &&
  !node.attributes?.length &&
  (treeEntries(node.children)?.every(treeEntryOk) ?? false)
/** A file tree as nested lists: folders as `name/` holding their entries, files as `name`. */
export function treeList(entries: Jsx[]): Extract<Node, { type: "list" }> {
  return {
    type: "list",
    ordered: false,
    spread: false,
    children: entries.map((entry) => {
      const name = String(entry.attributes!.find((attribute) => attribute.name === "name")!.value)
      const label: Extract<Node, { type: "paragraph" }> = {
        type: "paragraph",
        children: [{ type: "inlineCode", value: entry.name === "Folder" ? `${name}/` : name }],
      }
      const inner = entry.name === "Folder" ? treeEntries(entry.children)! : []
      const open = entry.attributes!.find((attribute) => attribute.name === "defaultOpen")
      if (inner.length) label.data = { hName: "summary" }
      return {
        type: "listItem",
        spread: false,
        ...(entry.name === "Folder" && {
          data: inner.length
            ? { hName: "li", docsFolderOpen: !!open && open.value !== "false" }
            : { hProperties: { dataDocsEmptyFolder: "" } },
        }),
        children: [label, ...(inner.length ? [treeList(inner)] : [])],
      }
    }),
  }
}

/** Read the expression attached by remark-mdx, without evaluating user code. */
function attributeExpression(attribute: NonNullable<Jsx["attributes"]>[number]) {
  const { value } = attribute
  if (
    attribute.type !== "mdxJsxAttribute" ||
    !record(value) ||
    value.type !== "mdxJsxAttributeValueExpression" ||
    !record(value.data) ||
    !record(value.data.estree) ||
    !Array.isArray(value.data.estree.body)
  )
    return
  const statement: unknown = value.data.estree.body[0]
  if (record(statement) && record(statement.expression)) return statement.expression
}

/** Accept literals and template text without substitutions. */
function literal(node: unknown): string | number | boolean | null | undefined {
  if (!record(node)) return
  if (node.type === "Literal") {
    const { value } = node
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    )
      return value
  }
  if (
    node.type === "TemplateLiteral" &&
    Array.isArray(node.expressions) &&
    !node.expressions.length &&
    Array.isArray(node.quasis)
  ) {
    const quasi: unknown = node.quasis[0]
    if (record(quasi) && record(quasi.value) && typeof quasi.value.cooked === "string")
      return quasi.value.cooked
  }
}

/** The entries of an object literal with plain keys. */
function objectEntries(node: unknown): [string, unknown][] | null {
  if (!record(node) || node.type !== "ObjectExpression" || !Array.isArray(node.properties))
    return null
  const entries: [string, unknown][] = []
  for (const property of node.properties as unknown[]) {
    if (
      !record(property) ||
      property.type !== "Property" ||
      property.computed ||
      property.method ||
      property.shorthand ||
      property.kind !== "init"
    )
      return null
    const key =
      record(property.key) && property.key.type === "Identifier"
        ? property.key.name
        : literal(property.key)
    if (typeof key !== "string" || !record(property.value)) return null
    entries.push([key, property.value])
  }
  return entries
}
function referenceLiteral(node: unknown) {
  if (
    record(node) &&
    node.type === "CallExpression" &&
    record(node.callee) &&
    node.callee.type === "Identifier" &&
    node.callee.name === "ref" &&
    Array.isArray(node.arguments) &&
    node.arguments.length === 1
  ) {
    const token = literal(node.arguments[0])
    if (typeof token === "string") return token
  }
}
export function conditionTest(element: Jsx): boolean | string | undefined {
  const [test, ...rest] = element.attributes ?? []
  if (element.type !== "mdxJsxFlowElement" || test?.name !== "test" || rest.length) return
  const expression = attributeExpression(test)
  const value = literal(expression)
  return typeof value === "boolean" ? value : referenceLiteral(expression)
}
/** Parse a finite, literal Include selection without evaluating MDX. */
export function includeDimensions(node: Jsx): Record<string, string> | undefined {
  const attrs = node.attributes?.filter((attribute) => attribute.name === "dimensions") ?? []
  if (attrs.length === 0) return {}
  if (attrs.length !== 1) return
  const entries = objectEntries(attributeExpression(attrs[0]!))
  if (!entries) return
  const result = Object.create(null) as Record<string, string>
  for (const [name, value] of entries) {
    const text = literal(value)
    if (!name.trim() || typeof text !== "string" || !text.trim() || Object.hasOwn(result, name))
      return
    result[name] = text
  }
  return result
}
/** Parse Include input without evaluating the MDX expression. */
export function includeArguments(
  node: Jsx,
  read: (ref: string, path: readonly string[]) => JsonValue,
) {
  const attrs = node.attributes?.filter((attribute) => attribute.name === "with") ?? []
  if (!attrs.length) return {}
  if (attrs.length !== 1) return
  const entries = objectEntries(attributeExpression(attrs[0]!))
  if (!entries) return
  function json(node: unknown, path: readonly string[]): JsonValue | undefined {
    if (!record(node) || path.length > 64) return
    const value = literal(node)
    if (value !== undefined) return value
    if (node.type === "UnaryExpression" && node.operator === "-") {
      const number = literal(node.argument)
      if (typeof number === "number") return -number
    }
    const reference = referenceLiteral(node)
    if (reference !== undefined) return read(reference, path)
    if (node.type === "ArrayExpression" && Array.isArray(node.elements)) {
      const items = node.elements.map((item: unknown, offset: number) =>
        json(item, [...path, String(offset)]),
      )
      if (items.every((item) => item !== undefined)) return items
    }
    const object = objectEntries(node)
    if (object) return fields(object, path)
  }
  function fields(entries: [string, unknown][], path: readonly string[]) {
    const result: Record<string, JsonValue> = {}
    Object.setPrototypeOf(result, null)
    for (const [name, input] of entries) {
      const value = json(input, [...path, name])
      if (value === undefined || Object.hasOwn(result, name)) return
      result[name] = value
    }
    return result
  }
  return fields(entries, [])
}
type TypeRow = {
  name: string
  type: string
  description: string
  default?: string
  required: boolean
  deprecated: boolean
}
const typeFields = {
  description: "string",
  type: "string",
  typeDescription: "string",
  default: "string",
  required: "boolean",
  deprecated: "boolean",
} as const
/**
 * A TypeTable's rows, read from its `type` attribute without evaluating it: an object literal of names to objects of
 * literal `description`, `type`, `typeDescription`, `default`, `required` and `deprecated`. Null for anything else.
 */
export function typeTableRows(node: Jsx): TypeRow[] | null {
  if (
    node.type !== "mdxJsxFlowElement" ||
    node.name !== "TypeTable" ||
    (node.children ?? []).some((child) => !blank(child))
  )
    return null
  const [attribute, ...rest] = node.attributes ?? []
  if (rest.length || attribute?.name !== "type") return null
  const rows = objectEntries(attributeExpression(attribute))
  if (!rows) return null
  const result: TypeRow[] = []
  for (const [name, spec] of rows) {
    const fields = objectEntries(spec)
    if (!fields) return null
    const values: Record<string, unknown> = {}
    for (const [key, item] of fields) {
      const expected = typeFields[key as keyof typeof typeFields]
      const read = literal(item)
      if (!expected || typeof read !== expected) return null
      values[key] = read
    }
    result.push({
      name,
      type: String(values.typeDescription ?? values.type ?? ""),
      description: String(values.description ?? ""),
      ...(typeof values.default === "string" ? { default: values.default } : {}),
      required: values.required === true,
      deprecated: values.deprecated === true,
    })
  }
  return result
}
/** The same columns as generated props tables; Default only when some row has one. */
export function typeTable(rows: TypeRow[]): Extract<Node, { type: "table" }> {
  const defaults = rows.some((row) => row.default !== undefined)
  const text = (value: string) => ({ type: "text" as const, value })
  const code = (value: string) => (value ? [{ type: "inlineCode" as const, value }] : [])
  type TableCell = Extract<Node, { type: "table" }>["children"][number]["children"][number]
  const cell = (children: TableCell["children"], field?: string): TableCell => ({
    type: "tableCell",
    children,
    data: {
      hProperties: field ? { role: "cell", dataDocsTypeField: field } : { role: "columnheader" },
    },
  })
  const head = ["Prop", "Type", "Required", ...(defaults ? ["Default"] : []), "Description"]
  const rowData = { hProperties: { role: "row" } }
  return {
    type: "table",
    data: { hProperties: { dataDocsTypeTable: "", role: "table" } },
    align: head.map(() => null),
    children: [
      { type: "tableRow", data: rowData, children: head.map((label) => cell([text(label)])) },
      ...rows.map((row) => ({
        type: "tableRow" as const,
        data: rowData,
        children: [
          cell(code(row.name), "name"),
          cell(code(row.type), "type"),
          cell([text(row.required ? "Yes" : "No")], row.required ? "required" : "optional"),
          ...(defaults ? [cell(code(row.default ?? ""), "default")] : []),
          cell(
            row.deprecated
              ? [
                  { type: "strong", children: [text("Deprecated.")] },
                  ...(row.description ? [text(` ${row.description}`)] : []),
                ]
              : row.description
                ? [text(row.description)]
                : [],
            "description",
          ),
        ],
      })),
    ],
  }
}

/** Tabs is checked apart, since its items attribute is an expression the general attribute rule refuses. */
export function tabPanels(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "Tabs") return
  if (
    (node.attributes ?? []).some(
      (attribute) =>
        attribute.name !== "items" &&
        !(
          attribute.name === "context" &&
          typeof attribute.value === "string" &&
          /^[A-Za-z][A-Za-z0-9._-]*$/.test(attribute.value)
        ),
    )
  )
    return
  const labels = tabItems(node)
  if (labels === null) return
  const panels: { tab: Jsx; title: string }[] = []
  for (const child of node.children ?? []) {
    if (blank(child)) continue
    const tabs = itemsOf(child, "Tab")
    if (!tabs) return
    for (const tab of tabs) {
      const title = tabLabel(tab, labels?.[panels.length])
      if (title === null) return
      panels.push({ tab, title })
    }
  }
  if (
    !labels ||
    labels.length === panels.length ||
    panels.every(({ tab }) => tabLabel(tab) !== null)
  )
    return panels
}

export function codeSourceAttributes(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "CodeBlock") return
  const props = attributes(node)
  if (!props?.src || node.children?.length || Object.keys(props).length !== node.attributes?.length)
    return
  if (
    Object.entries(props).some(
      ([key, value]) =>
        !["src", "region", "language"].includes(key) && !validCodeLineAttribute(key, value),
    )
  )
    return
  if (props.language !== undefined && !/^[a-zA-Z0-9_+#.-]+$/.test(props.language)) return
  if (props.region !== undefined && !/^[a-zA-Z0-9_.-]+$/.test(props.region)) return
  return props
}

/** The MDX and fenced spellings feed the same code, diagram and equation renderers. */
export function literalCode(node: Jsx): Extract<Node, { type: "code" }> | undefined {
  if (
    node.type !== "mdxJsxFlowElement" ||
    !["CodeBlock", "Diff", "Math", "Mermaid"].includes(node.name ?? "")
  )
    return
  const props = attributes(node)
  if (
    !props ||
    Object.keys(props).length !== node.attributes?.length ||
    Object.entries(props).some(
      ([key, value]) =>
        key !== "code" &&
        !(node.name === "CodeBlock" && (key === "language" || validCodeLineAttribute(key, value))),
    )
  )
    return
  const children = node.children ?? []
  const child = children.length === 1 ? children[0] : undefined
  const code =
    props.code ??
    (child?.type === "code"
      ? child.value
      : child?.type === "paragraph" &&
          child.children?.length === 1 &&
          child.children[0]?.type === "text"
        ? child.children[0].value
        : undefined)
  if (code === undefined || (props.code !== undefined && children.length)) return
  const lang =
    node.name === "CodeBlock"
      ? (props.language ?? (child?.type === "code" ? child.lang : undefined))
      : node.name!.toLowerCase()
  if (lang && !/^[a-zA-Z0-9_+#.-]+$/.test(lang)) return
  const controls = node.name === "CodeBlock" ? codeLineMeta(props) : ""
  const meta = [child?.type === "code" && child.meta, controls].filter(Boolean).join(" ")
  return { type: "code", value: code, lang, ...(meta && { meta }) }
}

/** Every code panel has an authored display name. Keep arbitrary MDX out of this literal projection. */
export function codeGroup(node: Jsx): Jsx | undefined {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "CodeGroup" || node.attributes?.length)
    return
  const children = node.children ?? []
  if (!children.length) return
  const seen = new Set<string>()
  const panels: Jsx[] = []
  for (const child of children) {
    if (child.type !== "code") return
    const label = codeTitle(child.meta) ?? child.lang
    if (!label || seen.has(label)) return
    seen.add(label)
    panels.push({
      type: "mdxJsxFlowElement",
      name: "Tab",
      attributes: [{ type: "mdxJsxAttribute", name: "value", value: label }],
      children: [child],
      position: child.position,
    })
  }
  return { ...node, name: "Tabs", children: panels }
}

/** Expand literal registry names into the same code panels authors can write by hand. */
export function packageInstall(node: Jsx): Jsx | undefined {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "PackageInstall" || node.children?.length)
    return
  const attrs = node.attributes ?? []
  const specs = attrs.find((attr) => attr.name === "packages")
  const flag = attrs.find((attr) => attr.name === "dev")
  if (
    attrs.length !== (flag ? 2 : 1) ||
    specs?.type !== "mdxJsxAttribute" ||
    typeof specs.value !== "string"
  )
    return
  if (flag && flag.type !== "mdxJsxAttribute") return
  const dev = !flag ? false : flag.value === null ? true : literal(attributeExpression(flag))
  if (typeof dev !== "boolean") return
  const packages = specs.value.trim().split(/\s+/)
  const registryPackage =
    /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:@[a-zA-Z0-9][a-zA-Z0-9._+-]*)?$/
  if (!packages.every((name) => registryPackage.test(name))) return
  const commands = packageInstallCommands(packages, dev)
  const labels = { npm: "npm", pnpm: "pnpm", yarn: "Yarn", bun: "Bun" } as const
  return {
    ...node,
    name: "Tabs",
    attributes: [],
    children: Object.entries(commands).map(([manager, command]) => ({
      type: "mdxJsxFlowElement",
      name: "Tab",
      attributes: [
        { type: "mdxJsxAttribute", name: "value", value: labels[manager as keyof typeof commands] },
      ],
      children: [{ type: "code", lang: "sh", value: command }],
    })),
  }
}

export function semanticMedia(
  node: Pick<Jsx, "type" | "name" | "attributes"> & { children?: readonly unknown[] },
): MediaBlock | undefined {
  if (
    node.type !== "mdxJsxFlowElement" ||
    (node.name !== "Audio" && node.name !== "Video") ||
    node.children?.length
  )
    return
  const values = attributes(node)
  if (
    !values ||
    Object.keys(values).some(
      (key) => !["src", "title", "transcript", "transcriptTitle"].includes(key),
    )
  )
    return
  const { src, title, transcript, transcriptTitle } = values
  const media = {
    type: "media",
    kind: node.name === "Audio" ? "audio" : "video",
    url: src,
    title,
    ...(transcript !== undefined || transcriptTitle !== undefined
      ? { transcript: { url: transcript, title: transcriptTitle } }
      : {}),
  }
  if (isMediaBlock(media)) return media
}
