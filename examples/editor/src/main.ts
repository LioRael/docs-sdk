import { buildSemanticIndex, createSemanticReader } from "@docs-sdk-dev/core"
import { composeView, detachFragment, parseContentMarkdown, projectContent, upgradeContentBlocks, type CustomBlockSchema, type ContentTree, type BlockProjection } from "@docs-sdk-dev/core/content"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { mountEditor } from "./adapter.js"

// A synchronous content key for this ephemeral example. Persistent hosts supply a cryptographic digest.
const store = createMemoryContentStore(value => value)
const id = "article:welcome"
const shared = { id: "fragment:hours", type: "fragment",
  provenance: [{ source: "hours.md" }] }
const noteSchema: CustomBlockSchema = { version: 2, validate: attrs => typeof attrs === "string",
  migrations: new Map([[1, attrs => {
    if (!attrs || typeof attrs !== "object" || !("text" in attrs) || typeof attrs.text !== "string") throw new Error("Expected legacy note text.")
    return attrs.text
  }]]) }
const extensions = new Map<string, BlockProjection>([["editor.note", {
  schema: noteSchema,
  project(attrs) {
    if (typeof attrs !== "string") throw new Error("A note requires text.")
    return [{ type: "paragraph", children: [{ type: "strong", children: [{ type: "text", value: attrs }] }] }]
  },
}]])
const legacy: ContentTree = { schemaVersion: 1, blocks: [...parseContentMarkdown("# Visitor guide\n\nWelcome to the [**garden** map](/map 'Visitor map'). ![Map legend](/legend.svg)").content.blocks.map((block, i) => ({ ...block, blockId: i ? "welcome" : "title" })),
  ...parseContentMarkdown("> From the visitor book:\n>\n> > Visit **early**.\n>\n> - East gate\n> - West gate").content.blocks.map(block => ({ ...block, blockId: "visitor-note" })),
  { type: "codeBlock", blockId: "directions", language: "text", value: "North gate" },
  ...parseContentMarkdown("3. Prepare the gate\n   - [x] Inspect the **lock**.\n   - [ ] Open the gate.\n4. Welcome visitors").content.blocks.map(block => ({ ...block, blockId: "opening" })),
  ...parseContentMarkdown("| Gate | Opens |\n| :--- | ---: |\n| **East** | 09:00 |\n| West | |").content.blocks.map(block => ({ ...block, blockId: "schedule" })),
  { type: "include", target: shared.id }, { type: "custom", name: "editor.note", attrs: { text: "Bring a water bottle." } }] }
const created = await store.commitBatch([
  { id: shared.id, expected: null, value: { format: "markdown", source: "Open Monday through Friday." } },
  { id, expected: null, value: { format: "blocks", content: legacy } },
])
let sharedRevision = created[0]!
const previous = created[1]!
const initial = upgradeContentBlocks(legacy, new Map([["editor.note", noteSchema]]))
const base = await store.commit(id, previous.revision, { format: "blocks", content: initial })
const session = createEditSession(base, store)
const element = (name: string) => document.getElementById(name)!
const revisionSelect = element("revision") as HTMLSelectElement
function resolveContent(published = false) {
  const value = published ? store.readPublished(id)?.value : session.preview()
  if (!value) return null
  const sharedValue = published ? store.readPublished(shared.id)?.value : sharedRevision.value
  if (sharedValue?.format !== "markdown") throw new Error("Missing shared hours.")
  if (value.format !== "blocks") throw new Error("Expected structured content.")
  const { index, diagnostics } = buildSemanticIndex([], { digest: value => value, entities: [
    { ...shared, data: parseContentMarkdown(sharedValue.source).content }, { id, type: "article", data: value.content, provenance: [] }] })
  if (diagnostics.length) throw new Error(diagnostics[0]!.message)
  return createSemanticReader(index)
}
function preview() {
  const reader = resolveContent(revisionSelect.value === "Published")
  element("preview").innerHTML = reader ? projectContent(composeView({ id: "help", document: id, context: {} }, reader, extensions).content).html : "No published revision."
  element("kiosk").innerHTML = reader ? projectContent(composeView({ id: "kiosk", document: shared.id, context: {} }, reader).content).html : "No published revision."
}
revisionSelect.onchange = preview
const hours = element("hours-source") as HTMLTextAreaElement
hours.value = sharedRevision.value.format === "markdown" ? sharedRevision.value.source : ""
element("hours-save").onclick = async () => {
  try {
    sharedRevision = await store.commit(shared.id, sharedRevision.revision, { format: "markdown", source: hours.value })
    preview()
    element("status").textContent = "Shared draft saved"
  } catch (error) {
    element("status").textContent = error instanceof Error ? error.message : String(error)
  }
}
const noteText = element("note-text") as HTMLInputElement
const editor = mountEditor(element("editor"), initial, patch => {
  session.apply([patch])
  preview()
  element("status").textContent = "Unsaved changes"
}, block => {
  const note = block?.type === "custom" && block.name === "editor.note" && typeof block.attrs === "string"
  element("note-panel").hidden = !note
  if (note) noteText.value = String(block.attrs)
}, [], message => { element("status").textContent = message })
element("note-apply").onclick = () => {
  const block = editor.selectedBlock()
  if (block?.type === "custom" && block.name === "editor.note") editor.replaceSelected([{ ...block, attrs: noteText.value }])
}
element("detach").onclick = () => {
  const block = editor.selectedBlock()
  if (block?.type !== "include") { element("status").textContent = "Select a fragment in the draft."; return }
  editor.replaceSelected(detachFragment(block, {}, resolveContent()!, extensions).content.blocks)
}
element("save").onclick = async () => { await session.commit(); element("status").textContent = "Draft saved" }
element("publish").onclick = async () => {
  const saved = await session.commit()
  store.publish(store.release()?.revision ?? null, { [id]: saved.revision, [shared.id]: sharedRevision.revision })
  preview()
  element("status").textContent = "Published"
}
preview()
