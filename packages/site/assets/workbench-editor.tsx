import { createMemo, createSignal, For, Show, untrack, onCleanup } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import {
  Select,
  SelectContent,
  SelectLabel,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select"
import { PreviewDiff } from "./preview-diff.tsx"
import { Textarea } from "@ui-sdk/solid/textarea"

export type Page = {
  key: string
  title: string
  route: string
  file?: string
  /** One-based source line when opening a Studio finding. */
  line?: number
  identity: { scope: string; id: string; dimensions: Record<string, string> }
  origin?: { kind: string; source: string }
  template?: { id: string }
}
type Source = {
  file: string
  source: string
  revision: string
  templates: {
    id: string
    sections: string[]
    schema?: { properties?: Record<string, { type?: string }>; required?: string[] }
  }[]
}
type Review = {
  file: string
  review: string
  before?: string
  candidate?: string
  source?: string
  removed?: string[]
  pages?: { key: string; markdown: string }[]
  removedSections?: string[]
  flattenedArtifacts?: string[]
}

export async function request<T>(name: string, input: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/__docs/workbench/" + name, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  })
  const result = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(result.error ?? response.statusText)
  return result
}

/** A `.doc.json` draft, which the text editor may leave in any shape. */
type TemplateInstance = {
  kind?: unknown
  template?: string
  sectionOrder?: unknown
  data?: Record<string, unknown>
}

function TemplateForm(props: { source: Source; draft: string; change(text: string): void }) {
  function instance() {
    if (!props.source.file.endsWith(".doc.json")) return
    try {
      const data = JSON.parse(props.draft) as TemplateInstance | null
      if (data?.kind === "template") return data
    } catch {
      /* The text editor can hold incomplete JSON. */
    }
  }
  const active = () =>
    props.source.templates.find((template) => template.id === instance()?.template)
  const fields = () => Object.keys(active()?.schema?.properties ?? {})
  const order = (): string[] => {
    const ids = active()?.sections ?? []
    const sectionOrder = instance()?.sectionOrder
    const chosen = Array.isArray(sectionOrder)
      ? sectionOrder.filter((id) => typeof id === "string")
      : []
    return [...chosen, ...ids.filter((id) => !chosen.includes(id))]
  }
  function change(patch: Record<string, unknown>) {
    props.change(JSON.stringify({ ...instance(), ...patch }, null, 2) + "\n")
  }
  function move(id: string, delta: number) {
    const next = order(),
      index = next.indexOf(id)
    next.splice(index, 1)
    next.splice(index + delta, 0, id)
    change({ sectionOrder: next })
  }
  return (
    <Show when={instance() && props.source.templates.length}>
      <details open>
        <summary>Template settings</summary>
        <Select
          items={props.source.templates.map((template) => template.id)}
          value={instance()?.template}
          onValueChange={(next) => {
            if (next !== null) change({ template: next, sectionOrder: undefined })
          }}
        >
          <SelectLabel>Template</SelectLabel>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectList />
          </SelectContent>
        </Select>
        <For each={fields()}>
          {(field) => {
            const type = () => active()?.schema?.properties?.[field]?.type
            const update = (value: unknown) =>
              change({ data: { ...instance()?.data, [field]: value } })
            return (
              <Show when={["string", "number", "integer", "boolean"].includes(type() ?? "")}>
                <Field>
                  <FieldLabel>{field}</FieldLabel>
                  <Show
                    when={type() === "boolean"}
                    fallback={
                      <Input
                        type={type() === "string" ? "text" : "number"}
                        required={active()?.schema?.required?.includes(field)}
                        value={String(instance()?.data?.[field] ?? "")}
                        onValueChange={(value) =>
                          update(
                            type() === "string" ? value : value === "" ? undefined : Number(value),
                          )
                        }
                      />
                    }
                  >
                    <Checkbox checked={instance()?.data?.[field] === true} onCheckedChange={update}>
                      <CheckboxIndicator>✓</CheckboxIndicator>
                    </Checkbox>
                  </Show>
                </Field>
              </Show>
            )
          }}
        </For>
        <ol>
          <For each={order()}>
            {(id) => (
              <li>
                {id}{" "}
                <Button
                  aria-label={"Move " + id + " earlier"}
                  disabled={order()[0] === id}
                  onClick={() => move(id, -1)}
                >
                  ↑
                </Button>
                <Button
                  aria-label={"Move " + id + " later"}
                  disabled={order().at(-1) === id}
                  onClick={() => move(id, 1)}
                >
                  ↓
                </Button>
              </li>
            )}
          </For>
        </ol>
      </details>
    </Show>
  )
}

type Folder = { path: string; pages: Page[]; children: Map<string, Folder> }
function groupDocuments(pages: Page[]) {
  const root: Folder = { path: "", pages: [], children: new Map() }
  for (const page of pages) {
    const parts = (page.identity.scope + "/" + page.identity.id).split("/")
    let folder = root
    for (const name of parts.slice(0, -1)) {
      let child = folder.children.get(name)
      if (!child) {
        child = { path: folder.path + name + "/", pages: [], children: new Map() }
        folder.children.set(name, child)
      }
      folder = child
    }
    folder.pages.push(page)
  }
  return root
}

function DocumentList(props: {
  folder: Folder
  selected?: Page
  expand?: boolean
  busy: boolean
  choose(page: Page): void
}) {
  return (
    <ul>
      <For each={[...props.folder.children]}>
        {([name, folder]) => (
          <li>
            <details
              open={
                props.expand ||
                (!!props.selected &&
                  (props.selected.identity.scope + "/" + props.selected.identity.id).startsWith(
                    folder.path,
                  ))
              }
            >
              <summary>{name}</summary>
              <DocumentList
                folder={folder}
                expand={props.expand}
                selected={props.selected}
                busy={props.busy}
                choose={props.choose}
              />
            </details>
          </li>
        )}
      </For>
      <For each={props.folder.pages}>
        {(item) => (
          <li>
            <Button
              disabled={props.busy}
              aria-current={props.selected?.key === item.key ? "page" : undefined}
              onClick={() => props.choose(item)}
            >
              {item.title}
              <small>
                {[
                  ...Object.entries(item.identity.dimensions).map(
                    ([key, value]) => key + "=" + value,
                  ),
                  item.origin?.kind === "overlay"
                    ? "Overlay"
                    : item.file?.endsWith(".doc.json")
                      ? "JSON"
                      : item.file?.endsWith(".mdx")
                        ? "MDX"
                        : item.file
                          ? "Markdown"
                          : "Generated",
                ].join(" · ")}
              </small>
            </Button>
          </li>
        )}
      </For>
    </ul>
  )
}

function revealLine(input: HTMLTextAreaElement, line: number) {
  // Read the DOM value because textareas normalize CRLF to a single character.
  const text = input.value
  let start = 0
  for (let current = 1; current < line; current++) {
    start = text.indexOf("\n", start) + 1
    if (start === 0) return
  }
  const end = text.indexOf("\n", start)
  input.focus()
  input.setSelectionRange(start, end === -1 ? text.length : end)
  // A selection does not scroll a textarea reliably. Measure the wrapped prefix
  // with the same styles, without changing the real value or its undo history.
  if (input.scrollHeight > input.clientHeight) {
    const measure = input.cloneNode(false)
    if (!(measure instanceof HTMLTextAreaElement)) return
    measure.removeAttribute("id")
    measure.removeAttribute("name")
    measure.inert = true
    Object.assign(measure.style, {
      position: "fixed",
      visibility: "hidden",
      height: "0",
      minHeight: "0",
      width: input.getBoundingClientRect().width + "px",
    })
    measure.value = text.slice(0, start)
    input.after(measure)
    const top = measure.scrollHeight
    measure.remove()
    input.scrollTop = top - input.clientHeight / 2
  }
}

export function Workbench(props: {
  studio?: {
    initial?: Page
    pages: Page[]
    selected(page: Page): void
    saved(): void
    download(file: string, source: string): void
    guard(check?: () => boolean): void
  }
}) {
  let editor: HTMLTextAreaElement | undefined
  const [pages, setPages] = createSignal<Page[]>([])
  const [page, setPage] = createSignal<Page>()
  const [source, setSource] = createSignal<Source>()
  const [draft, setDraft] = createSignal("")
  const [review, setReview] = createSignal<Review>()
  const [previous, setPrevious] = createSignal<string>()
  const [format, setFormat] = createSignal("overlay")
  const [status, setStatus] = createSignal("")
  const [busy, setBusy] = createSignal(true)
  const [query, setQuery] = createSignal("")
  const filtered = createMemo(() => {
    const term = query().trim().toLowerCase()
    return term
      ? pages().filter((page) =>
          [page.title, page.file, page.route, page.key].join(" ").toLowerCase().includes(term),
        )
      : pages()
  })
  const tree = createMemo(() => groupDocuments(filtered()))
  const dirty = () => source() && source()!.source !== draft()
  async function run(operation: () => Promise<void>) {
    setBusy(true)
    setStatus("")
    try {
      await operation()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }
  async function open(selected: Page) {
    const loaded = selected.file
      ? await request<Source>("source", { file: selected.file })
      : undefined
    setPage(selected)
    untrack(() => props.studio?.selected(selected))
    setSource(loaded)
    setDraft(loaded?.source ?? "")
    setReview(undefined)
    setPrevious(undefined)
  }
  async function loadPages() {
    try {
      const list = props.studio?.pages ?? (await request<Page[]>("pages", {}))
      setPages(list)
      const initial = props.studio?.initial
      const first = list.find((page) => page.key === initial?.key) ?? list[0]
      if (first) await open(first)
      const line = initial?.line
      if (line && initial.key === first?.key && initial.file) {
        requestAnimationFrame(() => {
          if (editor?.isConnected && page()?.key === initial.key) revealLine(editor, line)
        })
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }
  function canLeave() {
    return !dirty() && !busy()
  }
  untrack(() => props.studio?.guard(canLeave))
  onCleanup(() => props.studio?.guard())
  void untrack(loadPages)
  const input = () =>
    source()
      ? { file: source()!.file, expected: source()!.revision, candidate: draft() }
      : { identity: page()!.identity, format: format() }
  function edit(value: string) {
    setDraft(value)
    setReview(undefined)
  }
  async function preview() {
    setReview(await request<Review>(source() ? "preview" : "scaffold-preview", input()))
    setStatus("Preview ready.")
  }
  async function save() {
    const current = review()!
    const loaded = source()
    if (loaded) {
      const candidate = draft()
      const { revision } = await request<{ revision: string }>("apply", {
        file: loaded.file,
        expected: loaded.revision,
        candidate,
        review: current.review,
      })
      setSource({ ...loaded, revision, source: candidate })
      setPrevious(loaded.source)
      setReview(undefined)
    } else {
      const created = await request<Source>("scaffold-apply", {
        ...input(),
        review: current.review,
      })
      const selected = { ...page()!, file: created.file }
      setPages(pages().map((item) => (item.key === selected.key ? selected : item)))
      setPage(selected)
      setSource(created)
      setDraft(created.source)
      setReview(undefined)
      setPrevious(undefined)
    }
    props.studio?.saved()
    setStatus("Saved " + current.file)
  }
  return (
    <>
      <Show when={!props.studio}>
        <header>
          <h1>Docs Workbench</h1>
          <span>Local development</span>
        </header>
      </Show>
      <div class="workspace">
        <nav class="documents" aria-label="Documents">
          <Show when={props.studio}>
            <Input
              type="search"
              aria-label="Find a page"
              placeholder="Find a page"
              value={query()}
              onValueChange={setQuery}
            />
            <Show when={!filtered().length}>
              <p>No matching pages.</p>
            </Show>
          </Show>
          <DocumentList
            expand={!!query().trim()}
            folder={tree()}
            selected={page()}
            busy={busy()}
            choose={(next) => {
              if (
                next.key !== page()?.key &&
                (!dirty() || window.confirm("Discard unsaved changes?"))
              )
                void run(() => open(next))
            }}
          />
        </nav>
        <div class="editor">
          <Show when={page()}>
            {(selected) => (
              <section>
                <nav>
                  <a href={selected().route} target="_blank" rel="noreferrer">
                    Open published page
                  </a>
                  <a
                    href={"/__docs/inspect?route=" + encodeURIComponent(selected().route)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Inspect sources and evidence
                  </a>
                </nav>
                <Show
                  when={source()}
                  fallback={
                    <>
                      <p>
                        Generated from{" "}
                        {selected().origin?.source ?? selected().template?.id ?? selected().key}
                      </p>
                      <Select
                        disabled={busy()}
                        value={format()}
                        items={[
                          { value: "overlay", label: "Pinned overlay" },
                          { value: "markdown", label: "Markdown page" },
                          { value: "mdx", label: "MDX page" },
                          { value: "json", label: "JSON document" },
                        ]}
                        onValueChange={(value) => {
                          if (value === null) return
                          setFormat(value)
                          setReview(undefined)
                        }}
                      >
                        <SelectLabel>Create source</SelectLabel>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectList />
                        </SelectContent>
                      </Select>
                    </>
                  }
                >
                  {(loaded) => (
                    <>
                      <fieldset disabled={busy()} style="border:0;padding:0;margin:0">
                        <TemplateForm source={loaded()} draft={draft()} change={edit} />
                      </fieldset>
                      <label>
                        {loaded().file}
                        <Textarea
                          ref={(node) => {
                            editor = node
                          }}
                          aria-label="Page source"
                          disabled={busy()}
                          value={draft()}
                          onValueChange={edit}
                          spellcheck={false}
                        />
                      </label>
                    </>
                  )}
                </Show>
                <div class="actions">
                  <Show when={props.studio && source()}>
                    {(loaded) => (
                      <Button
                        disabled={busy()}
                        onClick={() => props.studio?.download(loaded().file, draft())}
                      >
                        Download source
                      </Button>
                    )}
                  </Show>
                  <Button
                    disabled={busy() || (!!source() && !dirty())}
                    onClick={() => void run(preview)}
                  >
                    Preview changes
                  </Button>
                  <Button
                    data-agent-confirm="Writes the reviewed source file"
                    data-variant={props.studio ? "solid" : undefined}
                    disabled={busy() || !review()}
                    onClick={() => void run(save)}
                  >
                    Save reviewed changes
                  </Button>
                  <Show when={source()}>
                    <Button
                      disabled={busy()}
                      onClick={() => {
                        if (
                          !dirty() ||
                          window.confirm("Discard unsaved changes and reload the current source?")
                        )
                          void run(() => open(untrack(page)!))
                      }}
                    >
                      Reload source
                    </Button>
                  </Show>
                  <Show when={dirty()}>
                    <Button disabled={busy()} onClick={() => edit(source()!.source)}>
                      Discard edits
                    </Button>
                  </Show>
                  <Show when={previous() !== undefined}>
                    <Button disabled={busy()} onClick={() => edit(previous()!)}>
                      Restore previous text
                    </Button>
                  </Show>
                </div>
              </section>
            )}
          </Show>
          <p role="status">{busy() && !page() ? "Opening page…" : status()}</p>
          <Show when={review()}>
            {(result) => (
              <section>
                <h2>Source review</h2>
                <Show
                  when={props.studio}
                  fallback={
                    <div class="diff">
                      <div>
                        <strong>Current</strong>
                        <pre>{result().before ?? "(new file)"}</pre>
                      </div>
                      <div>
                        <strong>Proposed</strong>
                        <pre>{result().candidate ?? result().source}</pre>
                      </div>
                    </div>
                  }
                >
                  <PreviewDiff
                    before={result().before ?? null}
                    after={result().candidate ?? result().source ?? null}
                  />
                </Show>
                <For each={result().removed}>{(route) => <p>Removed route · {route}</p>}</For>
                <For each={result().removedSections}>
                  {(section) => <p>Removed section ID · {section}</p>}
                </For>
                <For each={result().flattenedArtifacts}>
                  {(artifact) => <p>Converted to static text · {artifact}</p>}
                </For>
                <For each={result().pages}>
                  {(item) => (
                    <details>
                      <summary>{item.key}</summary>
                      <pre>{item.markdown}</pre>
                    </details>
                  )}
                </For>
              </section>
            )}
          </Show>
        </div>
      </div>
    </>
  )
}
