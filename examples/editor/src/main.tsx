import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Textarea } from "@ui-sdk/solid/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { canonicalJson, buildSemanticIndex } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import {
  affectedViews,
  composeView,
  isMediaBlock,
  type MediaBlock,
  detachFragment,
  parseContentMarkdown,
  projectContent,
  upgradeContentBlocks,
  type CustomBlockSchema,
  type ContentTree,
  type BlockProjection,
} from "@docs-sdk-dev/core/content"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import hoursSource from "../content/hours.md?raw"
import accessSource from "../content/access.md?raw"
import { mountEditor } from "./adapter.js"

// A synchronous content key for this ephemeral example. Persistent hosts supply a cryptographic digest.
const store = createMemoryContentStore((value) => value)
const id = "article:welcome"
const shared = {
  id: "fragment:hours",
  title: "Visitor hours",
  file: "content/hours.md",
  placement: "kiosk",
  placementTitle: "Kiosk hours",
  markdown: hoursSource,
}
const library = [
  shared,
  {
    id: "fragment:access",
    title: "Accessible entrance",
    file: "content/access.md",
    placement: "entrance",
    placementTitle: "Accessible entrance",
    markdown: accessSource,
  },
]
const links = Object.fromEntries(library.map((item) => [item.id, "#" + item.placement]))
const noteSchema: CustomBlockSchema = {
  version: 2,
  validate: (attrs) => typeof attrs === "string",
  migrations: new Map([
    [
      1,
      (attrs) => {
        if (
          !attrs ||
          typeof attrs !== "object" ||
          !("text" in attrs) ||
          typeof attrs.text !== "string"
        )
          throw new Error("Expected legacy note text.")
        return attrs.text
      },
    ],
  ]),
}
const extensions = new Map<string, BlockProjection>([
  [
    "editor.note",
    {
      schema: noteSchema,
      project(attrs) {
        if (typeof attrs !== "string") throw new Error("A note requires text.")
        return [
          {
            type: "paragraph",
            children: [{ type: "strong", children: [{ type: "text", value: attrs }] }],
          },
        ]
      },
    },
  ],
])
const initialNote = "Bring a water bottle."
const legacy: ContentTree = {
  schemaVersion: 1,
  blocks: [
    ...parseContentMarkdown(
      "# Visitor guide\n\nWelcome to the [**garden** map](/map 'Visitor map'). ![Map legend](/legend.svg)",
    ).content.blocks.map((block, i) => ({ ...block, blockId: i ? "welcome" : "title" })),
    ...parseContentMarkdown(
      "> From the visitor book:\n>\n> > Visit **early**.\n>\n> - East gate\n> - West gate",
    ).content.blocks.map((block) => ({ ...block, blockId: "visitor-note" })),
    { type: "codeBlock", blockId: "directions", language: "text", value: "North gate" },
    ...parseContentMarkdown(
      "3. Prepare the gate\n   - [x] Inspect the **lock**.\n   - [ ] Open the gate.\n4. Welcome visitors\n\n   > Ask for the visitor pass.\n\n   ```text\n   gate open\n   ```",
    ).content.blocks.map((block) => ({ ...block, blockId: "opening" })),
    ...parseContentMarkdown(
      "| Gate | Opens |\n| :--- | ---: |\n| **East** | 09:00 |\n| West | |",
    ).content.blocks.map((block) => ({ ...block, blockId: "schedule" })),
    { type: "include", target: shared.id },
    {
      type: "custom",
      name: "editor.note",
      attrs: { text: initialNote },
      fallbackText: initialNote,
    },
  ],
}
const created = await store.commitBatch([
  ...library.map((item) => ({
    id: item.id,
    expected: null,
    value: { format: "markdown" as const, source: item.markdown },
  })),
  { id, expected: null, value: { format: "blocks", content: legacy } },
])
const [fragments, setFragments] = createSignal(
  new Map(created.slice(0, -1).map((draft) => [draft.id, draft])),
)
const previous = created.at(-1)!
const initial = upgradeContentBlocks(legacy, new Map([["editor.note", noteSchema]]))
const base = await store.commit(id, previous.revision, { format: "blocks", content: initial })
const session = createEditSession(base, store)
const element = (name: string) => document.getElementById(name)!
const [revision, setRevision] = createSignal("Draft")
function contentIndex(release: string | undefined, drafts = fragments()) {
  const article = release === undefined ? null : store.readPublished(id, release)
  const value = release === undefined ? session.preview() : article?.value
  if (!value) throw new Error("Missing article " + id)
  const entities = library.map((item) => {
    const draft =
      release === undefined ? drafts.get(item.id) : store.readPublished(item.id, release)
    if (draft?.value.format !== "markdown") throw new Error("Missing fragment " + item.id)
    return {
      id: item.id,
      type: "fragment",
      data: parseContentMarkdown(draft.value.source).content,
      provenance: [{ source: item.file, revision: draft.revision }],
    }
  })
  if (value.format !== "blocks") throw new Error("Expected structured content.")
  const { index, diagnostics } = buildSemanticIndex([], {
    digest: (value) => value,
    entities: [
      ...entities,
      {
        id,
        type: "article",
        data: value.content,
        provenance: [{ source: id, revision: article?.revision ?? canonicalJson(value) }],
      },
    ],
  })
  if (diagnostics.length) throw new Error(diagnostics[0]!.message)
  return index
}
function resolveContent(published = false, drafts = fragments()) {
  const release = published ? store.release()?.revision : undefined
  if (published && release === undefined) return null
  return createSemanticReader(contentIndex(release, drafts))
}
const placements = [
  { id: "help", document: id, element: "preview", label: "Visitor guide" },
  ...library.map((item) => ({
    id: item.placement,
    document: item.id,
    element: item.placement,
    label: item.placementTitle,
  })),
]
function composedPlacements(reader: NonNullable<ReturnType<typeof resolveContent>>) {
  return placements.map(({ id, document }) =>
    composeView({ id, document, context: {}, links }, reader, extensions),
  )
}
let draftViews: ReturnType<typeof composedPlacements> = []
const [hours, setHours] = createSignal(shared.markdown)
const [affected, setAffected] = createSignal<string[]>([])
function reviewHours(source: string, drafts = fragments()) {
  const current = drafts.get(shared.id)!
  if (current.value.format === "markdown" && source === current.value.source) {
    setAffected([])
    return
  }
  const value = { format: "markdown" as const, source }
  const candidate = new Map(drafts).set(shared.id, {
    ...current,
    value,
    revision: canonicalJson(value),
  })
  const after = resolveContent(false, candidate)!
  const changed = affectedViews(draftViews, after)
  setAffected(
    placements
      .filter((placement) => changed.includes(placement.id))
      .map((placement) => placement.label),
  )
}
function preview(selected = revision(), drafts = fragments()) {
  draftViews = composedPlacements(resolveContent(false, drafts)!)
  const published = selected === "Published" ? resolveContent(true) : null
  const visible = selected === "Draft" ? draftViews : published && composedPlacements(published)
  placements.forEach(({ element: target }, index) => {
    element(target).innerHTML = visible
      ? projectContent(visible[index]!.content).html
      : "No published revision."
  })
  reviewHours(hours(), drafts)
}

async function saveHours() {
  try {
    const saved = await store.commit(shared.id, fragments().get(shared.id)!.revision, {
      format: "markdown",
      source: hours(),
    })
    const drafts = new Map(fragments()).set(shared.id, saved)
    setFragments(drafts)
    preview(revision(), drafts)
    element("status").textContent = "Shared draft saved"
  } catch (error) {
    element("status").textContent = error instanceof Error ? error.message : String(error)
  }
}
const [mediaTitle, setMediaTitle] = createSignal("")
const [mediaUrl, setMediaUrl] = createSignal("")
const [transcriptTitle, setTranscriptTitle] = createSignal("")
const [transcriptUrl, setTranscriptUrl] = createSignal("")
const [selectedMedia, setSelectedMedia] = createSignal<MediaBlock["kind"] | null>(null)
function writeMedia(kind: MediaBlock["kind"], replace = false) {
  const media = { type: "media" as const, kind, title: mediaTitle().trim(), url: mediaUrl().trim() }
  const transcript = { title: transcriptTitle().trim(), url: transcriptUrl().trim() }
  const block = { ...media, ...(transcript.title || transcript.url ? { transcript } : {}) }
  if (!isMediaBlock(block)) {
    element("status").textContent = isMediaBlock(media)
      ? "Enter a transcript title and a transcript URL starting with / or absolute HTTP(S), or clear both fields."
      : "Enter a title and a media URL starting with / or absolute HTTP(S)."
    return
  }
  if (replace) {
    const selected = editor.selectedBlock()
    if (selected?.type === "media") {
      const { transcript: _previous, ...previous } = selected
      editor.replaceSelected([{ ...previous, ...block }])
    }
  } else editor.appendBlock(block)
}
const [noteText, setNoteText] = createSignal<string | null>(null)
const [blockPosition, setBlockPosition] = createSignal<{
  index: number | undefined
  count: number
}>({ index: 0, count: initial.blocks.length })
const editor = mountEditor(
  element("editor"),
  initial,
  (patch) => {
    session.apply([patch])
    preview()
    element("status").textContent = "Unsaved changes"
  },
  (block, index, count) => {
    setBlockPosition({ index, count })
    setSelectedMedia(block?.type === "media" ? block.kind : null)
    if (block?.type === "media") {
      setMediaTitle(block.title)
      setMediaUrl(block.url)
      setTranscriptTitle(block.transcript?.title ?? "")
      setTranscriptUrl(block.transcript?.url ?? "")
    }
    const note =
      block?.type === "custom" && block.name === "editor.note" && typeof block.attrs === "string"
    setNoteText(note ? String(block.attrs) : null)
  },
  [],
  (message) => {
    element("status").textContent = message
  },
)
const [selectedId, setSelectedId] = createSignal(shared.id)
const selectedFragment = () => library.find((item) => item.id === selectedId())!
function fragmentMarkdown() {
  const draft = fragments().get(selectedId())!.value
  return draft.format === "markdown" ? draft.source : ""
}
function appendFragment(type: "include" | "reference") {
  const item = selectedFragment()
  editor.appendBlock(
    type === "reference" ? { type, target: item.id, label: item.title } : { type, target: item.id },
  )
}
function applyNote() {
  const block = editor.selectedBlock()
  if (block?.type !== "custom" || block.name !== "editor.note") return
  const text = noteText() ?? ""
  if (!text.trim()) {
    element("status").textContent = "Enter note text."
    return
  }
  editor.replaceSelected([{ ...block, attrs: text, fallbackText: text }])
}
function detach() {
  const block = editor.selectedBlock()
  if (block?.type !== "include") {
    element("status").textContent = "Select a fragment in the draft."
    return
  }
  editor.replaceSelected(
    detachFragment(block, {}, resolveContent()!, extensions, links).content.blocks,
  )
}
async function save() {
  await session.commit()
  element("status").textContent = "Draft saved"
}
const [exportUrl, setExportUrl] = createSignal<string>()
async function publish() {
  const saved = await session.commit()
  const release = store.publish(store.release()?.revision ?? null, {
    [id]: saved.revision,
    ...Object.fromEntries(library.map((item) => [item.id, fragments().get(item.id)!.revision])),
  })
  const publication = {
    release,
    view: { id: "help", document: id, context: {}, links },
    index: contentIndex(release.revision),
  }
  const previousUrl = exportUrl()
  setExportUrl(
    URL.createObjectURL(new Blob([JSON.stringify(publication)], { type: "application/json" })),
  )
  if (previousUrl) URL.revokeObjectURL(previousUrl)
  preview()
  element("status").textContent = "Published"
}
preview()

render(
  () => (
    <>
      <Button onClick={save}>Save draft</Button>
      <Button id="publish" onClick={publish}>
        Publish
      </Button>
      {exportUrl() && (
        <a href={exportUrl()} download="visitor-guide.json">
          Download published guide
        </a>
      )}
    </>
  ),
  element("actions"),
)
render(
  () => (
    <>
      <div class="actions">
        <Button
          disabled={(blockPosition().index ?? 0) <= 0}
          onClick={() => editor.editActiveBlock("up")}
        >
          Move block up
        </Button>
        <Button
          disabled={(blockPosition().index ?? Infinity) >= blockPosition().count - 1}
          onClick={() => editor.editActiveBlock("down")}
        >
          Move block down
        </Button>
        <Button
          disabled={blockPosition().index === undefined}
          onClick={() => editor.editActiveBlock("duplicate")}
        >
          Duplicate block
        </Button>
        <Button
          disabled={blockPosition().index === undefined}
          onClick={() => editor.editActiveBlock("delete")}
        >
          Delete block
        </Button>
      </div>
      <Collapsible>
        <CollapsibleTrigger>Audio and video</CollapsibleTrigger>
        <CollapsiblePanel>
          <Field>
            <FieldLabel>Media title</FieldLabel>
            <Input value={mediaTitle()} onValueChange={setMediaTitle} />
          </Field>
          <Field>
            <FieldLabel>Media URL</FieldLabel>
            <Input inputmode="url" value={mediaUrl()} onValueChange={setMediaUrl} />
          </Field>
          <Field>
            <FieldLabel>Transcript title (optional)</FieldLabel>
            <Input value={transcriptTitle()} onValueChange={setTranscriptTitle} />
          </Field>
          <Field>
            <FieldLabel>Transcript URL (optional)</FieldLabel>
            <Input inputmode="url" value={transcriptUrl()} onValueChange={setTranscriptUrl} />
          </Field>
          <Button onClick={() => writeMedia("audio")}>Append audio</Button>
          <Button onClick={() => writeMedia("video")}>Append video</Button>
          <Button disabled={!selectedMedia()} onClick={() => writeMedia(selectedMedia()!, true)}>
            Update selected media
          </Button>
        </CollapsiblePanel>
      </Collapsible>
      <Collapsible>
        <CollapsibleTrigger>Browse shared fragments</CollapsibleTrigger>
        <CollapsiblePanel>
          <Select
            value={selectedId()}
            onValueChange={(value) => {
              if (value) setSelectedId(value)
            }}
          >
            <SelectLabel>Fragment</SelectLabel>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {library.map((item) => (
                <SelectItem value={item.id}>{item.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p>
            <code>{selectedFragment().file}</code>
          </p>
          <blockquote>{fragmentMarkdown()}</blockquote>
          <Button onClick={() => appendFragment("include")}>Append shared content</Button>
          <Button onClick={() => appendFragment("reference")}>Append reference link</Button>
        </CollapsiblePanel>
      </Collapsible>
      <Button onClick={detach}>Detach selected fragment</Button>
      <div hidden={noteText() === null}>
        <Field>
          <FieldLabel>Note text</FieldLabel>
          <Input id="note-text" value={noteText() ?? ""} onValueChange={setNoteText} />
        </Field>
        <Button onClick={applyNote}>Apply note</Button>
      </div>
      <Collapsible>
        <CollapsibleTrigger>Edit shared hours</CollapsibleTrigger>
        <CollapsiblePanel>
          <Field>
            <FieldLabel>Hours in Markdown</FieldLabel>
            <Textarea
              rows={3}
              value={hours()}
              onValueChange={(source) => {
                setHours(source)
                reviewHours(source)
              }}
            />
          </Field>
          <div aria-live="polite">
            {affected().length > 0 && (
              <>
                <p>Saving changes these draft views</p>
                <ul aria-label="Affected draft views">
                  {affected().map((label) => (
                    <li>{label}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <Button onClick={saveHours}>Save shared hours</Button>
        </CollapsiblePanel>
      </Collapsible>
    </>
  ),
  element("inspector"),
)
render(
  () => (
    <Select
      value={revision()}
      onValueChange={(value) => {
        setRevision(value ?? "Draft")
        preview(value ?? "Draft")
      }}
    >
      <SelectLabel>Revision</SelectLabel>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {["Draft", "Published"].map((value) => (
          <SelectItem value={value}>{value}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
  element("revision"),
)
