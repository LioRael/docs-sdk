import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { buildSemanticIndex, createSemanticReader } from "@docs-sdk-dev/core"
import { composeView, detachFragment, parseContentMarkdown, projectContent, upgradeContentBlocks, type CustomBlockSchema, type ContentTree, type BlockProjection } from "@docs-sdk-dev/core/content"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import hoursSource from "../content/hours.md?raw"
import accessSource from "../content/access.md?raw"
import { mountEditor } from "./adapter.js"

// A synchronous content key for this ephemeral example. Persistent hosts supply a cryptographic digest.
const store = createMemoryContentStore(value => value)
const id = "article:welcome"
const shared = { id: "fragment:hours", title: "Visitor hours", file: "content/hours.md", placement: "kiosk", markdown: hoursSource }
const library = [shared, { id: "fragment:access", title: "Accessible entrance", file: "content/access.md", placement: "entrance",
  markdown: accessSource }]
const links = Object.fromEntries(library.map(item => [item.id, "#" + item.placement]))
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
  ...parseContentMarkdown("3. Prepare the gate\n   - [x] Inspect the **lock**.\n   - [ ] Open the gate.\n4. Welcome visitors\n\n   > Ask for the visitor pass.\n\n   ```text\n   gate open\n   ```").content.blocks.map(block => ({ ...block, blockId: "opening" })),
  ...parseContentMarkdown("| Gate | Opens |\n| :--- | ---: |\n| **East** | 09:00 |\n| West | |").content.blocks.map(block => ({ ...block, blockId: "schedule" })),
  { type: "include", target: shared.id }, { type: "custom", name: "editor.note", attrs: { text: "Bring a water bottle." } }] }
const created = await store.commitBatch([
  ...library.map(item => ({ id: item.id, expected: null, value: { format: "markdown" as const, source: item.markdown } })),
  { id, expected: null, value: { format: "blocks", content: legacy } },
])
const [fragments, setFragments] = createSignal(new Map(created.slice(0, -1).map(draft => [draft.id, draft])))
const previous = created.at(-1)!
const initial = upgradeContentBlocks(legacy, new Map([["editor.note", noteSchema]]))
const base = await store.commit(id, previous.revision, { format: "blocks", content: initial })
const session = createEditSession(base, store)
const element = (name: string) => document.getElementById(name)!
const [revision, setRevision] = createSignal("Draft")
function resolveContent(published = false, drafts = fragments()) {
  const value = published ? store.readPublished(id)?.value : session.preview()
  if (!value) return null
  const entities = library.map(item => {
    const draft = published ? store.readPublished(item.id) : drafts.get(item.id)
    if (draft?.value.format !== "markdown") throw new Error("Missing fragment " + item.id)
    return { id: item.id, type: "fragment", data: parseContentMarkdown(draft.value.source).content,
      provenance: [{ source: item.file, revision: draft.revision }] }
  })
  if (value.format !== "blocks") throw new Error("Expected structured content.")
  const { index, diagnostics } = buildSemanticIndex([], { digest: value => value, entities: [
    ...entities, { id, type: "article", data: value.content, provenance: [] }] })
  if (diagnostics.length) throw new Error(diagnostics[0]!.message)
  return createSemanticReader(index)
}
function preview(selected = revision(), drafts = fragments()) {
  const reader = resolveContent(selected === "Published", drafts)
  element("preview").innerHTML = reader ? projectContent(composeView({ id: "help", document: id, context: {}, links }, reader, extensions).content).html : "No published revision."
  for (const item of library) element(item.placement).innerHTML = reader
    ? projectContent(composeView({ id: item.placement, document: item.id, context: {}, links }, reader).content).html : "No published revision."
}

const [hours, setHours] = createSignal(shared.markdown)
async function saveHours() {
  try {
    const saved = await store.commit(shared.id, fragments().get(shared.id)!.revision, { format: "markdown", source: hours() })
    const drafts = new Map(fragments()).set(shared.id, saved)
    setFragments(drafts)
    preview(revision(), drafts)
    element("status").textContent = "Shared draft saved"
  } catch (error) {
    element("status").textContent = error instanceof Error ? error.message : String(error)
  }
}
const [noteText, setNoteText] = createSignal<string | null>(null)
const [blockPosition, setBlockPosition] = createSignal<{ index: number | undefined; count: number }>({ index: 0, count: initial.blocks.length })
const editor = mountEditor(element("editor"), initial, patch => {
  session.apply([patch])
  preview()
  element("status").textContent = "Unsaved changes"
}, (block, index, count) => {
  setBlockPosition({ index, count })
  const note = block?.type === "custom" && block.name === "editor.note" && typeof block.attrs === "string"
  setNoteText(note ? String(block.attrs) : null)
}, [], message => { element("status").textContent = message })
const [selectedId, setSelectedId] = createSignal(shared.id)
const selectedFragment = () => library.find(item => item.id === selectedId())!
function fragmentMarkdown() {
  const draft = fragments().get(selectedId())!.value
  return draft.format === "markdown" ? draft.source : ""
}
function appendFragment(type: "include" | "reference") {
  const item = selectedFragment()
  editor.appendBlock(type === "reference" ? { type, target: item.id, label: item.title } : { type, target: item.id })
}
function applyNote() {
  const block = editor.selectedBlock()
  if (block?.type === "custom" && block.name === "editor.note") editor.replaceSelected([{ ...block, attrs: noteText() ?? "" }])
}
function detach() {
  const block = editor.selectedBlock()
  if (block?.type !== "include") { element("status").textContent = "Select a fragment in the draft."; return }
  editor.replaceSelected(detachFragment(block, {}, resolveContent()!, extensions, links).content.blocks)
}
async function save() { await session.commit(); element("status").textContent = "Draft saved" }
async function publish() {
  const saved = await session.commit()
  store.publish(store.release()?.revision ?? null, { [id]: saved.revision, ...Object.fromEntries(library.map(item => [item.id, fragments().get(item.id)!.revision])) })
  preview()
  element("status").textContent = "Published"
}
preview()

render(() => <><Button onClick={save}>Save draft</Button><Button id="publish" onClick={publish}>Publish</Button></>, element("actions"))
render(() => <>
  <div class="actions">
    <Button disabled={(blockPosition().index ?? 0) <= 0} onClick={() => editor.editActiveBlock("up")}>Move block up</Button>
    <Button disabled={(blockPosition().index ?? Infinity) >= blockPosition().count - 1} onClick={() => editor.editActiveBlock("down")}>Move block down</Button>
    <Button disabled={blockPosition().index === undefined} onClick={() => editor.editActiveBlock("duplicate")}>Duplicate block</Button>
    <Button disabled={blockPosition().index === undefined} onClick={() => editor.editActiveBlock("delete")}>Delete block</Button>
  </div>
  <Collapsible><CollapsibleTrigger>Browse shared fragments</CollapsibleTrigger><CollapsiblePanel>
    <Select value={selectedId()} onValueChange={value => { if (value) setSelectedId(value) }}>
      <SelectLabel>Fragment</SelectLabel><SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>{library.map(item => <SelectItem value={item.id}>{item.title}</SelectItem>)}</SelectContent>
    </Select>
    <p><code>{selectedFragment().file}</code></p><blockquote>{fragmentMarkdown()}</blockquote>
    <Button onClick={() => appendFragment("include")}>Append shared content</Button>
    <Button onClick={() => appendFragment("reference")}>Append reference link</Button>
  </CollapsiblePanel></Collapsible>
  <Button onClick={detach}>Detach selected fragment</Button>
  <div hidden={noteText() === null}><Field><FieldLabel>Note text</FieldLabel>
    <Input id="note-text" value={noteText() ?? ""} onValueChange={setNoteText} />
  </Field><Button onClick={applyNote}>Apply note</Button></div>
  <Collapsible><CollapsibleTrigger>Edit shared hours</CollapsibleTrigger><CollapsiblePanel>
    <Field><FieldLabel>Hours in Markdown</FieldLabel><Textarea rows={3} value={hours()} onValueChange={setHours} /></Field>
    <Button onClick={saveHours}>Save shared hours</Button>
  </CollapsiblePanel></Collapsible>
</>, element("inspector"))
render(() => <Select value={revision()} onValueChange={value => { setRevision(value ?? "Draft"); preview(value ?? "Draft") }}>
  <SelectLabel>Revision</SelectLabel><SelectTrigger><SelectValue /></SelectTrigger>
  <SelectContent>{["Draft", "Published"].map(value => <SelectItem value={value}>{value}</SelectItem>)}</SelectContent>
</Select>, element("revision"))
