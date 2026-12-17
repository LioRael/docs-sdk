import {
  Fragment,
  Schema,
  Slice,
  type Mark,
  type NodeSpec,
  type Node as EditorNode,
} from "prosemirror-model"
import { EditorState, NodeSelection, Plugin } from "prosemirror-state"
import { EditorView } from "prosemirror-view"
import { tableEditing } from "prosemirror-tables"
import { tables, portableTables } from "./tables.js"
import { splitListItem, liftListItem, sinkListItem } from "prosemirror-schema-list"
import { baseKeymap, toggleMark } from "prosemirror-commands"
import { closeHistory, history, undo, redo } from "prosemirror-history"
import { keymap } from "prosemirror-keymap"
import {
  isContentTree,
  type ContentBlock,
  type ContentTree,
  type Inline,
  type InlineAnnotation,
  type JsonValue,
  type ListBlock,
  type LiteralBlock,
  type TableAlignment,
} from "@docs-sdk-dev/core/content"
import type { ContentPatch } from "@docs-sdk-dev/core/edit"

type StructuredBlock = Exclude<LiteralBlock, { type: "markdown" | "media" }>

/** Values stored under each attribute name that this schema declares. */
interface EditorAttrs {
  blockId: string | null
  losses: LiteralBlock["losses"] | null
  parameters: ContentTree["parameters"] | null
  block: ContentBlock
  depth: Extract<StructuredBlock, { type: "heading" }>["depth"]
  language: string | null
  meta: string | null
  start: number | null
  spread: boolean | null
  checked: boolean | null
  align: TableAlignment
  url: string
  title: string | null
  alt: string
  name: string
  attrs: JsonValue
  version: number | null
}

/** ProseMirror types attributes as `any`; read them through the shapes declared above. */
const attrsOf = (node: EditorNode) => node.attrs as Readonly<EditorAttrs>

const blockAttrs = { blockId: { default: null }, losses: { default: null } }
const domAddress = (node: EditorNode) => {
  const { blockId } = attrsOf(node)
  return blockId ? { "data-block-id": blockId } : {}
}

function embeddedSpec(structured: boolean): NodeSpec {
  return {
    group: "block",
    atom: true,
    selectable: true,
    attrs: { ...blockAttrs, block: {} },
    parseDOM: [
      {
        tag: "div[data-docs-block]",
        getAttrs(element) {
          try {
            const block = JSON.parse(element.getAttribute("data-docs-block")!) as ContentBlock
            if (
              !isContentTree({ schemaVersion: 1, blocks: [block] }) ||
              block.blockId !== undefined
            )
              return false
            return (block.type === "table" || block.type === "list") === structured
              ? { block }
              : false
          } catch {
            return false
          }
        },
      },
    ],
    toDOM(node) {
      const { block } = attrsOf(node)
      const label =
        block.type === "media"
          ? block.title
          : block.type === "reference"
            ? block.label
            : block.type === "include"
              ? block.target
              : block.type === "custom"
                ? block.name
                : block.type
      return [
        "div",
        {
          ...domAddress(node),
          class: "embedded",
          contenteditable: "false",
          "data-docs-block": JSON.stringify(block),
        },
        label,
      ]
    },
  }
}

function readSpread(element: HTMLElement) {
  const value = element.getAttribute("data-spread")
  return value === "true" ? true : value === "false" ? false : null
}

function listSpec(ordered: boolean): NodeSpec {
  const tag = ordered ? "ol" : "ul"
  return {
    group: "block",
    content: "listItem+",
    attrs: { ...blockAttrs, start: { default: null }, spread: { default: null } },
    parseDOM: [
      {
        tag,
        getAttrs: (element) => {
          const raw = ordered ? element.getAttribute("start") : null
          const start = raw !== null && /^\d{1,9}$/.test(raw) ? Number(raw) : null
          return { start, spread: readSpread(element) }
        },
      },
    ],
    toDOM: (node) => [
      tag,
      { ...domAddress(node), start: attrsOf(node).start, "data-spread": attrsOf(node).spread },
      0,
    ],
  }
}

const structuredChildren =
  "(paragraph | heading | codeBlock | blockquote | bulletList | orderedList | table | structuredAtom)*"

const schema = new Schema({
  nodes: {
    doc: { content: "block*", attrs: { parameters: { default: null } } },
    paragraph: {
      group: "block",
      content: "inline*",
      attrs: blockAttrs,
      toDOM: (node) => ["p", domAddress(node), 0],
      parseDOM: [{ tag: "p" }],
    },
    heading: {
      group: "block",
      content: "inline*",
      attrs: { ...blockAttrs, depth: { default: 2 } },
      toDOM: (node) => ["h" + attrsOf(node).depth, domAddress(node), 0],
      parseDOM: [1, 2, 3, 4, 5, 6].map((depth) => ({ tag: "h" + depth, attrs: { depth } })),
    },
    codeBlock: {
      group: "block",
      content: "text*",
      marks: "",
      code: true,
      defining: true,
      attrs: { ...blockAttrs, language: { default: null }, meta: { default: null } },
      toDOM: (node) => {
        const { language, meta } = attrsOf(node)
        return [
          "pre",
          { ...domAddress(node), "data-language": language, "data-meta": meta },
          ["code", 0],
        ]
      },
      parseDOM: [
        {
          tag: "pre",
          preserveWhitespace: "full",
          getAttrs: (el) => {
            const language = el.getAttribute("data-language")
            const meta = el.getAttribute("data-meta")
            const block = {
              type: "codeBlock",
              value: "",
              ...(language && { language }),
              ...(meta && { meta }),
            }
            return isContentTree({ schemaVersion: 1, blocks: [block] }) ? { language, meta } : {}
          },
        },
      ],
    },
    blockquote: {
      group: "block",
      defining: true,
      content: structuredChildren,
      attrs: blockAttrs,
      toDOM: (node) => ["blockquote", domAddress(node), 0],
      parseDOM: [{ tag: "blockquote" }],
    },
    ...tables,
    table: {
      ...tables.table,
      attrs: blockAttrs,
      toDOM: (node) => ["table", domAddress(node), ["tbody", 0]],
    },
    orderedList: listSpec(true),
    bulletList: listSpec(false),
    listItem: {
      content: structuredChildren,
      defining: true,
      selectable: false,
      attrs: { checked: { default: null }, spread: { default: null } },
      parseDOM: [
        {
          tag: "li",
          getAttrs: (el) => ({
            checked:
              el.querySelector<HTMLInputElement>(
                ":scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]:first-child",
              )?.checked ?? null,
            spread: readSpread(el),
          }),
        },
      ],
      toDOM(node) {
        const { checked, spread } = attrsOf(node)
        const attrs = { "data-spread": spread }
        if (checked == null) return ["li", attrs, 0]
        return [
          "li",
          attrs,
          [
            "input",
            {
              type: "checkbox",
              "aria-label": "Task complete",
              contenteditable: "false",
              ...(checked && { checked: "" }),
            },
          ],
          ["div", 0],
        ]
      },
    },
    embedded: embeddedSpec(false),
    structuredAtom: embeddedSpec(true),
    link: {
      inline: true,
      isolating: true,
      group: "inline",
      content: "(text | image | hardBreak | annotation)*",
      attrs: { url: {}, title: { default: null } },
      toDOM: (node) => {
        const { url, title } = attrsOf(node)
        return ["span", { "data-docs-link": url, title }, 0]
      },
      parseDOM: [
        {
          tag: "span[data-docs-link]",
          getAttrs: (el) => ({
            url: el.getAttribute("data-docs-link"),
            title: el.getAttribute("title"),
          }),
        },
        {
          tag: "a[href]",
          getAttrs: (el) => ({ url: el.getAttribute("href"), title: el.getAttribute("title") }),
        },
      ],
    },
    annotation: {
      inline: true,
      isolating: true,
      group: "inline",
      content: "inline*",
      attrs: { name: {}, attrs: {}, version: { default: null } },
      toDOM: (node) => ["span", { "data-docs-annotation": JSON.stringify(node.attrs) }, 0],
      parseDOM: [
        {
          tag: "span[data-docs-annotation]",
          getAttrs: (el) => {
            try {
              const { name, attrs, version } = JSON.parse(
                el.getAttribute("data-docs-annotation")!,
              ) as Pick<InlineAnnotation, "name" | "attrs"> & { version?: number | null }
              const mark = {
                type: "annotation",
                name,
                attrs,
                ...(version != null && { version }),
                children: [],
              }
              return isContentTree({
                schemaVersion: 1,
                blocks: [{ type: "paragraph", children: [mark] }],
              })
                ? { name, attrs, version }
                : false
            } catch {
              return false
            }
          },
        },
      ],
    },
    image: {
      inline: true,
      atom: true,
      group: "inline",
      attrs: { url: {}, alt: {}, title: { default: null } },
      toDOM: (node) => {
        const { url, alt, title } = attrsOf(node)
        return ["span", { "data-docs-image": url, "data-alt": alt, title }, alt || "Image"]
      },
      parseDOM: [
        {
          tag: "span[data-docs-image]",
          getAttrs: (el) => ({
            url: el.getAttribute("data-docs-image"),
            alt: el.getAttribute("data-alt") ?? "",
            title: el.getAttribute("title"),
          }),
        },
        {
          tag: "img[src]",
          getAttrs: (el) => ({
            url: el.getAttribute("src"),
            alt: el.getAttribute("alt") ?? "",
            title: el.getAttribute("title"),
          }),
        },
      ],
    },
    hardBreak: {
      inline: true,
      group: "inline",
      selectable: false,
      leafText: () => "\n",
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
    text: { group: "inline" },
  },
  marks: {
    strong: { toDOM: () => ["strong", 0], parseDOM: [{ tag: "strong" }, { tag: "b" }] },
    strikethrough: { toDOM: () => ["del", 0], parseDOM: [{ tag: "del" }, { tag: "s" }] },
    emphasis: { toDOM: () => ["em", 0], parseDOM: [{ tag: "em" }, { tag: "i" }] },
    code: { toDOM: () => ["code", 0], parseDOM: [{ tag: "code" }] },
  },
})

function toEditor(block: ContentBlock): EditorNode {
  if (block.type === "table")
    return schema.node(
      "table",
      block,
      block.rows.map((row, index) =>
        schema.node(
          "table_row",
          null,
          row.map((cell, column) =>
            schema.node(
              index === 0 ? "table_header" : "table_cell",
              { align: block.align[column] },
              schema.node("paragraph", null, editorInlines(cell)),
            ),
          ),
        ),
      ),
    )
  if (block.type === "list")
    return schema.node(
      block.ordered ? "orderedList" : "bulletList",
      block,
      block.items.map((item) => schema.node("listItem", item, item.blocks.map(toEditor))),
    )
  if (block.type === "blockquote")
    return schema.node("blockquote", block, block.blocks.map(toEditor))
  if (block.type === "codeBlock")
    return schema.node("codeBlock", block, block.value ? schema.text(block.value) : undefined)
  if (block.type !== "paragraph" && block.type !== "heading") {
    const { blockId, ...data } = block
    return schema.node("embedded", { block: data, blockId })
  }
  return schema.node(block.type, block, editorInlines(block.children))
}

function editorInlines(children: Inline[], marks: readonly Mark[] = []): EditorNode[] {
  return children.flatMap((node): EditorNode[] => {
    if (node.type === "hardBreak") return [schema.node("hardBreak", null, undefined, marks)]
    if (node.type === "image") return [schema.node("image", node, undefined, marks)]
    if (node.type === "link" || node.type === "annotation")
      return [schema.node(node.type, node, editorInlines(node.children), marks)]
    if ("children" in node)
      return editorInlines(node.children, schema.mark(node.type).addToSet(marks))
    return node.value
      ? [
          schema.text(
            node.value,
            node.type === "code" ? schema.mark("code").addToSet(marks) : marks,
          ),
        ]
      : []
  })
}

function contentInlines(parent: EditorNode): Inline[] {
  const children: Inline[] = []
  type Format = "strong" | "emphasis" | "strikethrough"
  const open: { type: Format; children: Inline[] }[] = []
  parent.forEach((child) => {
    const { url, alt, title, name, attrs, version } = attrsOf(child)
    let value: Inline
    if (child.type.name === "hardBreak") value = { type: "hardBreak" }
    else if (child.type.name === "image")
      value = { type: "image", url, alt, ...(title != null && { title }) }
    else if (child.type.name === "annotation")
      value = {
        type: "annotation",
        name,
        attrs,
        ...(version != null && { version }),
        children: contentInlines(child),
      }
    else if (child.type.name === "link")
      value = {
        type: "link",
        url,
        children: contentInlines(child),
        ...(title != null && { title }),
      }
    else
      value = {
        type: child.marks.some((mark) => mark.type.name === "code") ? "code" : "text",
        value: child.text!,
      }
    const formats = child.marks
      .map((mark) => mark.type.name)
      .filter(
        (name): name is Format =>
          name === "strong" || name === "emphasis" || name === "strikethrough",
      )
    let shared = 0
    while (shared < open.length && open[shared]!.type === formats[shared]) shared++
    open.length = shared
    let target = open.at(-1)?.children ?? children
    for (const type of formats.slice(shared)) {
      const wrapper = { type, children: [] as Inline[] }
      target.push(wrapper)
      open.push(wrapper)
      target = wrapper.children
    }
    target.push(value)
  })
  return children
}

function fromEditor(node: EditorNode): ContentBlock {
  const { blockId } = attrsOf(node)
  const address = blockId ? { blockId } : {}
  if (node.type.name === "embedded") return { ...attrsOf(node).block, ...address }
  return { ...structuredBlock(node), ...address }
}

function contentList(node: EditorNode): ListBlock {
  const { start, spread } = attrsOf(node)
  const items: ListBlock["items"] = []
  node.forEach((item) => {
    const blocks: ListBlock["items"][number]["blocks"] = []
    item.forEach((child) => blocks.push(structuredBlock(child)))
    const itemAttrs = attrsOf(item)
    items.push({
      blocks,
      ...(itemAttrs.checked != null && { checked: itemAttrs.checked }),
      ...(itemAttrs.spread != null && { spread: itemAttrs.spread }),
    })
  })
  return {
    type: "list",
    ordered: node.type.name === "orderedList",
    items,
    ...(start != null && { start }),
    ...(spread != null && { spread }),
  }
}

function structuredBlock(node: EditorNode): StructuredBlock {
  const { losses } = attrsOf(node)
  const evidence = losses == null ? {} : { losses }
  if (node.type.name === "orderedList" || node.type.name === "bulletList")
    return { ...contentList(node), ...evidence }
  if (node.type.name === "table") {
    const align = node.child(0).content.content.map((cell) => attrsOf(cell).align)
    const rows = node.content.content.map((row) =>
      row.content.content.map((cell) => contentInlines(cell.child(0))),
    )
    return { type: "table", align, rows, ...evidence }
  }
  if (node.type.name === "structuredAtom") return attrsOf(node).block as StructuredBlock
  if (node.type.name === "blockquote") {
    const blocks: Extract<LiteralBlock, { type: "blockquote" }>["blocks"] = []
    node.forEach((child) => blocks.push(structuredBlock(child)))
    return { type: "blockquote", blocks, ...evidence }
  }
  if (node.type.name === "codeBlock") {
    const { language, meta } = attrsOf(node)
    return {
      type: "codeBlock",
      value: node.textContent,
      ...evidence,
      ...(language && { language }),
      ...(meta && { meta }),
    }
  }
  const children = contentInlines(node)
  return node.type.name === "heading"
    ? { type: "heading", depth: attrsOf(node).depth, children, ...evidence }
    : { type: "paragraph", children, ...evidence }
}

/** Bind ProseMirror transactions to revision-local top-level splices. Unchanged blocks retain original JSON. */
export function editorDocument(content: ContentTree) {
  return schema.node("doc", { parameters: content.parameters }, content.blocks.map(toEditor))
}

export function portableDocument(doc: EditorNode): ContentTree {
  const blocks: ContentBlock[] = []
  doc.forEach((node) => blocks.push(fromEditor(node)))
  const { parameters } = attrsOf(doc)
  const tree: ContentTree = {
    schemaVersion: 1,
    blocks,
    ...(parameters != null && { parameters }),
  }
  if (!isContentTree(tree)) throw new Error("The document contains unsupported content.")
  return tree
}

function activeTopLevelBlock(state: EditorState) {
  const { $from, to } = state.selection
  const index = $from.index(0)
  const node = state.doc.maybeChild(index)
  const start = $from.depth ? $from.before(1) : $from.pos
  if (node && to <= start + node.nodeSize) return { index, node, start }
}

export function mountEditor(
  element: HTMLElement,
  content: ContentTree,
  apply: (patch: ContentPatch) => void,
  select: (block: ContentBlock | null, index: number | undefined, count: number) => void = () => {},
  plugins: readonly Plugin[] = [],
  report: (message: string) => void = () => {},
) {
  const state = EditorState.create({
    doc: editorDocument(content),
    plugins: [
      ...plugins,
      history(),
      portableTables(report),
      new Plugin({
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((tr) => tr.docChanged)) return null
          const seen = new Set<string>()
          const tr = state.tr
          state.doc.forEach((node, pos) => {
            const id = attrsOf(node).blockId
            if (!id) return
            if (seen.has(id)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, blockId: null })
            seen.add(id)
          })
          return tr.docChanged ? tr : null
        },
      }),
      keymap({
        Enter: (state, dispatch) => {
          const { $from } = state.selection
          if ($from.parent.type.spec.code) return false
          const task = $from.depth >= 2 && $from.node(-1).attrs.checked != null
          return splitListItem(schema.nodes.listItem!, task ? { checked: false } : undefined)(
            state,
            dispatch,
          )
        },
        "Mod-[": liftListItem(schema.nodes.listItem!),
        "Mod-]": sinkListItem(schema.nodes.listItem!),
        "Shift-Enter": (state, dispatch) => {
          const parent = state.selection.$from.parent
          if (!parent.inlineContent) return false
          const tr = state.tr
          if (parent.type.spec.code) tr.insertText("\n")
          else tr.replaceSelectionWith(schema.nodes.hardBreak!.create())
          dispatch?.(tr.scrollIntoView())
          return true
        },
        "Mod-z": undo,
        "Mod-y": redo,
        "Mod-Shift-z": redo,
        "Mod-b": toggleMark(schema.marks.strong!),
        "Mod-i": toggleMark(schema.marks.emphasis!),
        "Mod-Shift-x": toggleMark(schema.marks.strikethrough!),
      }),
      keymap(baseKeymap),
      tableEditing(),
    ],
  })
  const view: EditorView = new EditorView(element, {
    state,
    attributes: { role: "textbox", "aria-label": "Article content", "aria-multiline": "true" },
    handleDOMEvents: {
      mousedown(_view, event) {
        return event.target instanceof HTMLInputElement && event.target.type === "checkbox"
      },
      click(view, event) {
        const input = event.target
        if (!(input instanceof HTMLInputElement) || input.type !== "checkbox") return false
        const item = input.closest("li")
        if (!item?.parentNode) return false
        const pos = view.posAtDOM(
          item.parentNode,
          Array.from(item.parentNode.childNodes).indexOf(item),
        )
        const node = view.state.doc.nodeAt(pos)
        if (node?.type !== schema.nodes.listItem || node.attrs.checked == null) return false
        event.preventDefault()
        view.dispatch(
          view.state.tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            checked: !node.attrs.checked,
          }),
        )
        return true
      },
    },
    transformPasted(slice) {
      const nodes: EditorNode[] = []
      slice.content.forEach((node) =>
        nodes.push(
          node.attrs.blockId
            ? node.type.create({ ...node.attrs, blockId: null }, node.content, node.marks)
            : node,
        ),
      )
      return new Slice(Fragment.fromArray(nodes), slice.openStart, slice.openEnd)
    },
    dispatchTransaction(transaction) {
      const before = view.state.doc
      const next = view.state.apply(transaction)
      if (!before.eq(next.doc)) {
        const after = next.doc
        let first = 0,
          oldEnd = before.childCount,
          newEnd = after.childCount
        while (first < oldEnd && first < newEnd && before.child(first).eq(after.child(first)))
          first++
        while (
          oldEnd > first &&
          newEnd > first &&
          before.child(oldEnd - 1).eq(after.child(newEnd - 1))
        ) {
          oldEnd--
          newEnd--
        }
        const insert: ContentBlock[] = []
        for (let i = first; i < newEnd; i++) insert.push(fromEditor(after.child(i)))
        const single = insert.length === 1 ? insert[0] : undefined
        if (
          single?.blockId &&
          oldEnd === first + 1 &&
          before.child(first).attrs.blockId === single.blockId
        )
          apply({ type: "block.replace", blockId: single.blockId, block: single })
        else apply({ type: "blocks.splice", index: first, remove: oldEnd - first, insert })
      }
      view.updateState(next)
      select(
        next.selection instanceof NodeSelection && next.selection.node.isBlock
          ? fromEditor(next.selection.node)
          : null,
        activeTopLevelBlock(next)?.index,
        next.doc.childCount,
      )
    },
  })
  return {
    view,
    destroy: () => view.destroy(),
    selectedBlock() {
      const selection = view.state.selection
      return selection instanceof NodeSelection && selection.node.isBlock
        ? fromEditor(selection.node)
        : null
    },
    editActiveBlock(action: "up" | "down" | "duplicate" | "delete") {
      const { state } = view
      const active = activeTopLevelBlock(state)
      if (!active) return
      const { index, node, start } = active
      const end = start + node.nodeSize
      const tr = closeHistory(state.tr)
      if (action === "delete") {
        tr.delete(start, end)
      } else {
        let target = end
        if (action === "duplicate") {
          tr.insert(
            target,
            node.type.create({ ...node.attrs, blockId: null }, node.content, node.marks),
          )
        } else {
          const sibling = state.doc.maybeChild(index + (action === "up" ? -1 : 1))
          if (!sibling) return
          target = action === "up" ? start - sibling.nodeSize : start + sibling.nodeSize
          tr.delete(start, end).insert(target, node)
        }
        tr.setSelection(NodeSelection.create(tr.doc, target))
      }
      view.dispatch(tr.scrollIntoView())
      view.focus()
    },
    appendBlock(block: ContentBlock) {
      const end = view.state.doc.content.size
      const transaction = view.state.tr.insert(end, toEditor(block))
      view.dispatch(
        transaction.setSelection(NodeSelection.create(transaction.doc, end)).scrollIntoView(),
      )
      view.focus()
    },
    replaceSelected(blocks: ContentBlock[]) {
      const selection = view.state.selection
      if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return false
      view.dispatch(view.state.tr.replaceWith(selection.from, selection.to, blocks.map(toEditor)))
      return true
    },
  }
}
