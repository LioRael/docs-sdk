import { Fragment, Schema, Slice, type Mark, type Node as EditorNode } from "prosemirror-model"
import { EditorState, NodeSelection, Plugin } from "prosemirror-state"
import { EditorView } from "prosemirror-view"
import { baseKeymap, toggleMark } from "prosemirror-commands"
import { history, undo, redo } from "prosemirror-history"
import { keymap } from "prosemirror-keymap"
import { isContentTree, type ContentBlock, type ContentTree, type Inline } from "@docs-sdk-dev/core/content"
import type { ContentPatch } from "@docs-sdk-dev/core/edit"

const addressAttrs = { blockId: { default: null } }
const domAddress = (node: EditorNode) => node.attrs.blockId ? { "data-block-id": node.attrs.blockId } : {}

const schema = new Schema({
  nodes: {
    doc: { content: "block*" },
    paragraph: { group: "block", content: "text*", attrs: addressAttrs, toDOM: node => ["p", domAddress(node), 0], parseDOM: [{ tag: "p" }] },
    heading: { group: "block", content: "text*", attrs: { ...addressAttrs, depth: { default: 2 } },
      toDOM: node => ["h" + node.attrs.depth, domAddress(node), 0], parseDOM: [1, 2, 3, 4, 5, 6].map(depth => ({ tag: "h" + depth, attrs: { depth } })) },
    embedded: { group: "block", atom: true, selectable: true, attrs: { ...addressAttrs, block: {} },
      parseDOM: [{ tag: "div[data-docs-block]", getAttrs(element) {
        try {
          const block: unknown = JSON.parse(element.getAttribute("data-docs-block")!)
          return isContentTree({ schemaVersion: 1, blocks: [block] }) ? { block } : false
        } catch { return false }
      } }], toDOM(node) {
      const block: ContentBlock = node.attrs.block
      const label = block.type === "include" ? block.target : block.type === "custom" ? block.name : block.type
      return ["div", { ...domAddress(node), class: "embedded", contenteditable: "false", "data-docs-block": JSON.stringify(block) }, label]
    } },
    text: { group: "inline" },
  },
  marks: {
    strong: { toDOM: () => ["strong", 0], parseDOM: [{ tag: "strong" }, { tag: "b" }] },
    emphasis: { toDOM: () => ["em", 0], parseDOM: [{ tag: "em" }, { tag: "i" }] },
    code: { toDOM: () => ["code", 0], parseDOM: [{ tag: "code" }] },
  },
})

function toEditor(block: ContentBlock) {
  if (block.type !== "paragraph" && block.type !== "heading") {
    const { blockId, ...data } = block
    return schema.node("embedded", { block: data, blockId })
  }
  const leaves: EditorNode[] = []
  const append = (inline: Inline, marks: readonly Mark[]) => {
    if ("children" in inline) {
      const nested = schema.mark(inline.type).addToSet(marks)
      for (const child of inline.children) append(child, nested)
    } else if (inline.value) leaves.push(schema.text(inline.value, inline.type === "code" ? schema.mark("code").addToSet(marks) : marks))
  }
  block.children.forEach(inline => append(inline, []))
  return schema.node(block.type, { blockId: block.blockId, ...(block.type === "heading" && { depth: block.depth }) }, leaves)
}

function fromEditor(node: EditorNode): ContentBlock {
  const address = node.attrs.blockId ? { blockId: node.attrs.blockId as string } : {}
  if (node.type.name === "embedded") return { ...node.attrs.block, ...address }
  const children: Inline[] = []
  node.forEach(child => {
    let value: Inline = { type: child.marks.some(mark => mark.type.name === "code") ? "code" : "text", value: child.text! }
    for (const mark of [...child.marks].reverse()) {
      if (mark.type.name === "strong" || mark.type.name === "emphasis") value = { type: mark.type.name, children: [value] }
    }
    children.push(value)
  })
  return node.type.name === "heading" ? { ...address, type: "heading", depth: node.attrs.depth, children } : { ...address, type: "paragraph", children }
}

/** Bind ProseMirror transactions to revision-local top-level splices. Unchanged blocks retain original JSON. */
export function mountEditor(element: HTMLElement, content: ContentTree, apply: (patch: ContentPatch) => void,
  select: (block: ContentBlock | null) => void = () => {}) {
  const state = EditorState.create({ doc: schema.node("doc", null, content.blocks.map(toEditor)), plugins: [history(), new Plugin({
    appendTransaction(transactions, _old, state) {
      if (!transactions.some(tr => tr.docChanged)) return null
      const seen = new Set<string>()
      const tr = state.tr
      state.doc.forEach((node, pos) => {
        const id = node.attrs.blockId
        if (!id) return
        if (seen.has(id)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, blockId: null })
        seen.add(id)
      })
      return tr.docChanged ? tr : null
    },
  }), keymap({
    "Mod-z": undo, "Mod-y": redo, "Mod-Shift-z": redo, "Mod-b": toggleMark(schema.marks.strong!),
    "Mod-i": toggleMark(schema.marks.emphasis!),
  }), keymap(baseKeymap)] })
  const view: EditorView = new EditorView(element, { state,
    attributes: { role: "textbox", "aria-label": "Article content", "aria-multiline": "true" },
    transformPasted(slice) {
      const nodes: EditorNode[] = []
      slice.content.forEach(node => nodes.push(node.attrs.blockId
        ? node.type.create({ ...node.attrs, blockId: null }, node.content, node.marks) : node))
      return new Slice(Fragment.fromArray(nodes), slice.openStart, slice.openEnd)
    },
    dispatchTransaction(transaction) {
      const before = view.state.doc
      const next = view.state.apply(transaction)
      if (!before.eq(next.doc)) {
        const after = next.doc
        let first = 0, oldEnd = before.childCount, newEnd = after.childCount
        while (first < oldEnd && first < newEnd && before.child(first).eq(after.child(first))) first++
        while (oldEnd > first && newEnd > first && before.child(oldEnd - 1).eq(after.child(newEnd - 1))) { oldEnd--; newEnd-- }
        const insert: ContentBlock[] = []
        for (let i = first; i < newEnd; i++) insert.push(fromEditor(after.child(i)))
        const single = insert.length === 1 ? insert[0] : undefined
        if (single?.blockId && oldEnd === first + 1 && before.child(first).attrs.blockId === single.blockId)
          apply({ type: "block.replace", blockId: single.blockId, block: single })
        else apply({ type: "blocks.splice", index: first, remove: oldEnd - first, insert })
      }
      view.updateState(next)
      select(next.selection instanceof NodeSelection ? fromEditor(next.selection.node) : null)
    },
  })
  return {
    destroy: () => view.destroy(),
    selectedBlock() {
      const selection = view.state.selection
      return selection instanceof NodeSelection ? fromEditor(selection.node) : null
    },
    replaceSelected(blocks: ContentBlock[]) {
      const selection = view.state.selection
      if (!(selection instanceof NodeSelection)) return false
      view.dispatch(view.state.tr.replaceWith(selection.from, selection.to, blocks.map(toEditor)))
      return true
    },
  }
}
