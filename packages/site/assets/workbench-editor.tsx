import { Collapsible, CollapsibleTrigger, CollapsiblePanel } from "@ui-sdk/solid/collapsible"
import { DetailDialog } from "./studio-detail.tsx"
import { request } from "./workbench-request.ts"
import { Choice, Check, Confirm, Pending } from "./studio-controls.tsx"
import { createMemo, createSignal, For, Show, untrack, onCleanup } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/solid/menu"
import { text, Icon, ActionLabel, FilePath } from "./studio-elements.tsx"
import { PreviewDiff } from "./preview-diff.tsx"
import { Preview as DevicePreview } from "./studio-preview.tsx"
import { Textarea } from "@ui-sdk/solid/textarea"
import { checkpoint, forget, storageIssue } from "./studio-checkpoint.ts"
import type { Backup, DraftCopy, MergeProgress } from "./studio-backups.ts"
import { inlineCopy, type StudioDraft } from "./studio-draft.ts"
import { mergeSource } from "./studio-merge.ts"
import { Conflicts } from "./studio-conflicts.tsx"

export type Page = {
  key: string
  reviewQueries?: Record<string, string>
  title: string
  route: string
  file?: string
  /** One-based source line when opening a Studio finding. */
  line?: number
  note?: { revision: string; offset: number; markdown: string }
  recover?: DraftCopy | Backup
  handoff?: StudioDraft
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
      <section class="docs-studio-template">
        <h3>{text("Template settings", "模板设置")}</h3>
        <div class="docs-studio-stack">
          <Choice
            label={text("Template", "模板")}
            items={props.source.templates.map(({ id }) => ({ value: id, label: id }))}
            value={instance()?.template ?? ""}
            change={(next) => change({ template: next, sectionOrder: undefined })}
          />
          <For each={fields()}>
            {(field) => {
              const type = () => active()?.schema?.properties?.[field]?.type
              const update = (value: unknown) =>
                change({ data: { ...instance()?.data, [field]: value } })
              return (
                <Show when={["string", "number", "integer", "boolean"].includes(type() ?? "")}>
                  <Show
                    when={type() === "boolean"}
                    fallback={
                      <Field>
                        <FieldLabel>{field}</FieldLabel>
                        <Input
                          type={type() === "string" ? "text" : "number"}
                          required={active()?.schema?.required?.includes(field)}
                          value={String(instance()?.data?.[field] ?? "")}
                          onValueChange={(value) =>
                            update(
                              type() === "string"
                                ? value
                                : value === ""
                                  ? undefined
                                  : Number(value),
                            )
                          }
                        />
                      </Field>
                    }
                  >
                    <Check
                      label={field}
                      checked={instance()?.data?.[field] === true}
                      change={update}
                    />
                  </Show>
                </Show>
              )
            }}
          </For>
          <div>
            <Show when={order().length}>
              <strong>{text("Section order", "章节顺序")}</strong>
            </Show>
            <ol>
              <For each={order()}>
                {(id) => (
                  <li>
                    <div class="docs-studio-row">
                      <span>{id}</span>{" "}
                      <Button
                        class="docs-studio-icon"
                        aria-label={text("Move " + id + " earlier", "将 " + id + " 上移")}
                        disabled={order()[0] === id}
                        onClick={() => move(id, -1)}
                      >
                        <Icon name="up" />
                      </Button>
                      <Button
                        class="docs-studio-icon"
                        aria-label={text("Move " + id + " later", "将 " + id + " 下移")}
                        disabled={order().at(-1) === id}
                        onClick={() => move(id, 1)}
                      >
                        <Icon name="down" />
                      </Button>
                    </div>
                  </li>
                )}
              </For>
            </ol>
          </div>
        </div>
      </section>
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
  busy: boolean
  choose(page: Page): void
}) {
  return (
    <ul>
      <For each={[...props.folder.children]}>
        {([name, folder]) => (
          <li>
            <Collapsible
              defaultOpen={
                !!props.selected &&
                (props.selected.identity.scope + "/" + props.selected.identity.id).startsWith(
                  folder.path,
                )
              }
            >
              <CollapsibleTrigger>
                <Icon name="folder" />
                {name}
              </CollapsibleTrigger>
              <CollapsiblePanel keepMounted>
                <DocumentList
                  folder={folder}
                  selected={props.selected}
                  busy={props.busy}
                  choose={props.choose}
                />
              </CollapsiblePanel>
            </Collapsible>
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
    initial: Page
    back(): void
    saved(): void
    download(file: string, source: string): void
    guard(check: () => string | undefined): () => void
  }
}) {
  let editor: HTMLTextAreaElement | undefined
  let form: HTMLElement | undefined
  let lastField: HTMLElement | undefined
  const [pages, setPages] = createSignal<Page[]>([])
  const [page, setPage] = createSignal<Page>()
  const [source, setSource] = createSignal<Source>()
  const copy = untrack(() => (props.studio ? checkpoint() : undefined))
  copy?.listen()
  const [conflicts, setConflicts] = createSignal<{
    merge: ReturnType<typeof mergeSource>
    disk: Source
    recovering?: DraftCopy | Backup
    progress?: MergeProgress
    remember(progress: MergeProgress): void
  }>()
  const [draft, setDraft] = createSignal("")
  // Keep the last committed string in the preview while an IME updates the
  // source or a template field. The controls still receive every input.
  const [beforeComposition, setBeforeComposition] = createSignal<string>()
  const previewSource = createMemo(() => beforeComposition() ?? draft())
  const [review, setReview] = createSignal<Review>()
  // A local comparison can be read while the host checks the whole project. Only
  // a successful response supplies the review token required by save().
  const [checking, setChecking] = createSignal<{
    controller: AbortController
    draft: Omit<Review, "review">
  }>()
  const comparison = () => review() ?? checking()?.draft
  onCleanup(() => checking()?.controller.abort())
  const [discarded, setDiscarded] = createSignal<string>()
  const [previous, setPrevious] = createSignal<string>()
  const [format, setFormat] = createSignal("overlay")
  const [reloading, setReloading] = createSignal(false)
  const reading = new AbortController()
  onCleanup(() => reading.abort())
  const [status, setStatus] = createSignal("")
  const [failed, setFailed] = createSignal(false)
  let changes: HTMLElement | undefined
  const [busy, setBusy] = createSignal(true)
  const tree = createMemo(() => groupDocuments(pages()))
  const dirty = () => source() && source()!.source !== draft()
  async function run(operation: () => Promise<unknown>) {
    if (busy()) return
    setBusy(true)
    setFailed(false)
    setStatus("")
    try {
      await operation()
    } catch (error) {
      setFailed(true)
      setStatus(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }
  async function open(selected: Page) {
    const loaded = selected.file
      ? await request<Source>("source", { file: selected.file }, reading.signal)
      : undefined
    copy?.clear()
    setPage(selected)
    setSource(loaded)
    setBeforeComposition(undefined)
    setDraft(loaded?.source ?? "")
    setDiscarded(undefined)
    setReview(undefined)
    setPrevious(undefined)
    return loaded
  }
  function focusDraft(line?: number) {
    requestAnimationFrame(() => {
      if (!form?.isConnected || form.hidden) return
      // WebKit can keep focus in the outgoing, now inert, Review tab for one
      // frame. A late response should still respect focus on a live control.
      const active = document.activeElement
      if (
        active &&
        !active.matches("body, .docs-dev-dialog") &&
        !active.closest("[inert], [hidden]")
      )
        return
      if (line && editor?.isConnected) {
        revealLine(editor, line)
        return
      }
      const field = lastField?.isConnected
        ? lastField
        : form.querySelector<HTMLElement>(
            'input:not([type="hidden"], [aria-hidden="true"]), [role="combobox"], textarea',
          )
      // Let touch users read the source before the software keyboard takes the screen.
      const target = !field || matchMedia("(pointer: coarse)").matches ? form : field
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: "nearest", behavior: "instant" })
    })
  }
  async function loadPages() {
    try {
      const initial = props.studio?.initial
      const list = initial ? [initial] : await request<Page[]>("pages", {}, reading.signal)
      setPages(list)
      const loaded = list[0] && (await open(list[0]))
      if (initial?.recover && loaded && initial.recover.file === loaded.file) {
        reconcile(loaded, initial.recover)
      } else if (initial?.note) {
        const { revision, offset, markdown } = initial.note
        if (loaded && loaded.revision === revision && offset <= loaded.source.length) {
          edit(loaded.source.slice(0, offset) + markdown + loaded.source.slice(offset), loaded)
          setStatus(
            text(
              "Note added to the draft. Preview changes before saving.",
              "补充已加入草稿，保存前请预览修改。",
            ),
          )
        } else {
          setFailed(true)
          setStatus(text("The passage changed. Check it again.", "段落已变化，请重新核对。"))
        }
      }
      if (initial && !conflicts()) focusDraft(initial.line)
    } catch (error) {
      setFailed(true)
      setStatus(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }
  function leaveReason() {
    if (!page()) return
    if (busy()) return text("Wait for the source operation to finish.", "请等待源码操作完成。")
    if (dirty())
      return text(
        "Save or discard your changes before leaving this view.",
        "离开前请先保存或放弃源码修改。",
      )
  }
  const unregister = untrack(() => props.studio?.guard(leaveReason))
  if (unregister) onCleanup(unregister)
  void untrack(loadPages)
  const input = () =>
    source()
      ? { file: source()!.file, expected: source()!.revision, candidate: draft() }
      : { identity: page()!.identity, format: format() }
  function edit(value: string, file = source()) {
    setDraft(value)
    setReview(undefined)
    setDiscarded(undefined)
    setFailed(false)
    setStatus("")
    if (!copy || !file) return
    if (value === file.source) copy.clear()
    else
      copy.schedule(() =>
        untrack(beforeComposition) !== undefined
          ? undefined
          : {
              file: file.file,
              route: untrack(() => props.studio!.initial.route),
              original: file.source,
              candidate: value,
              mode: "source",
            },
      )
  }
  function accept(disk: Source, candidate: string, recovering?: DraftCopy | Backup) {
    const rebased = disk.source !== (recovering?.original ?? source()?.source)
    setConflicts(undefined)
    setSource(disk)
    setPrevious(undefined)
    const handoff = recovering && props.studio?.initial.handoff
    if (handoff) {
      // Transfer the existing key. If the merged text exceeds the browser
      // quota, the last inline snapshot survives the failed replacement.
      copy?.adopt(inlineCopy.detach())
      handoff.transfer()
      props.studio?.saved()
    }
    edit(candidate, disk)
    const clean = disk.source === candidate
    const stored = clean || copy?.flush()
    if (recovering && "id" in recovering && stored) forget(recovering)
    setStatus(
      clean
        ? text("Your draft matches the file on disk.", "草稿与磁盘上的文件一致。")
        : rebased
          ? text(
              "Changes merged into your draft. Preview before saving.",
              "修改已合并到草稿，保存前请预览。",
            )
          : text("Draft restored. Preview before saving.", "草稿已恢复，保存前请预览。"),
    )
    focusDraft()
  }
  function reconcile(disk: Source, recovering?: DraftCopy | Backup) {
    const original = recovering?.original ?? source()!.source
    const mine = recovering?.candidate ?? draft()
    setReview(undefined)
    setStatus("")
    setFailed(false)
    if (original === disk.source) return accept(disk, mine, recovering)
    const merge = mergeSource(original, mine, disk.source)
    const result = merge.resolve()
    if (result !== undefined) accept(disk, result, recovering)
    else {
      // Keep the original edits until the entire merge is accepted. A live
      // inline editor still owns its copy while the conflict view is open.
      const handoff = recovering && props.studio?.initial.handoff
      const owner = handoff ? inlineCopy : copy!
      const route = props.studio!.initial.route
      let fork = recovering && "id" in recovering ? recovering : undefined
      setConflicts({
        disk,
        merge,
        recovering,
        progress: recovering?.progress ?? owner.progress(original, mine),
        remember(progress) {
          owner.schedule(() => ({
            mode: handoff ? "inline" : "source",
            file: disk.file,
            route,
            original,
            candidate: mine,
            progress,
          }))
          if (fork && owner.flush()) {
            forget(fork)
            fork = undefined
          }
        },
      })
    }
  }
  async function fileChanged(loaded: Source | undefined) {
    if (!copy || !loaded || !dirty()) return false
    const disk = await request<Source>("source", { file: loaded.file }, reading.signal).catch(
      () => undefined,
    )
    if (!disk || reading.signal.aborted || disk.revision === loaded.revision) return false
    reconcile(disk)
    return true
  }
  function keep() {
    if (!copy?.keep()) return
    setReview(undefined)
    setDraft(source()!.source)
    requestAnimationFrame(() => {
      if (!reading.signal.aborted) props.studio?.back()
    })
  }
  function focusChanges() {
    requestAnimationFrame(() => {
      if (!changes?.isConnected) return
      changes.focus({ preventScroll: true })
      changes.closest(".docs-dev-editor")?.scrollTo({ top: 0 })
    })
  }
  async function preview() {
    const loaded = source()
    const controller = props.studio && loaded ? new AbortController() : undefined
    if (controller && loaded) {
      setChecking({
        controller,
        draft: { file: loaded.file, before: loaded.source, candidate: draft() },
      })
      setStatus(text("Checking pages and links…", "正在检查页面和链接…"))
      focusChanges()
    }
    try {
      const result = await request<Review>(
        loaded ? "preview" : "scaffold-preview",
        input(),
        controller?.signal,
      )
      if (controller?.signal.aborted) return
      setReview(result)
      setStatus(text("Preview ready.", "预览已就绪。"))
      if (props.studio && !controller) focusChanges()
    } catch (error) {
      if (!controller?.signal.aborted && !(await fileChanged(loaded))) throw error
    } finally {
      setChecking(undefined)
    }
  }
  async function save() {
    const current = review()!
    const loaded = source()
    if (loaded) {
      const candidate = draft()
      let revision: string
      try {
        const applied = await request<{ revision: string }>("apply", {
          file: loaded.file,
          expected: loaded.revision,
          candidate,
          review: current.review,
        })
        revision = applied.revision
      } catch (error) {
        if (await fileChanged(loaded)) return
        throw error
      }
      copy?.clear()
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
    setDiscarded(undefined)
    props.studio?.saved()
    setStatus(text("Saved " + current.file, "已保存 " + current.file))
  }
  function reloadSource() {
    void run(() => open(untrack(page)!))
  }
  function reload() {
    if (!dirty()) reloadSource()
    else if (props.studio) setReloading(true)
    else if (window.confirm("Discard unsaved changes and reload the current source?"))
      reloadSource()
  }
  function backToDraft() {
    checking()?.controller.abort()
    setReview(undefined)
    setStatus("")
    setFailed(false)
    focusDraft()
  }

  return (
    <>
      <Show when={!props.studio}>
        <header>
          <h1>Docs Workbench</h1>
          <span>Local development</span>
        </header>
      </Show>
      <div class={props.studio ? "docs-studio-source-frame" : "workspace"}>
        <Show when={!props.studio}>
          <nav class="documents" aria-label="Documents">
            <DocumentList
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
        </Show>
        <div class={props.studio ? "docs-studio-source" : "editor"}>
          <Show when={props.studio && storageIssue()}>
            <p role="alert">{storageIssue()}</p>
          </Show>
          <Show when={conflicts()} keyed>
            {(state) => (
              <Conflicts
                file={state.disk.file}
                merge={state.merge}
                revision={state.disk.revision}
                progress={state.progress}
                remember={state.remember}
                crlf={state.disk.source.includes("\r\n")}
                busy={busy()}
                cancel={() => {
                  setConflicts(undefined)
                  if (state.recovering) props.studio?.back()
                  else focusDraft()
                }}
                accept={(result) => accept(state.disk, result, state.recovering)}
              />
            )}
          </Show>
          <Show when={page()}>
            {(selected) => (
              <section
                ref={(node) => {
                  form = node
                }}
                tabindex={props.studio ? -1 : undefined}
                onCompositionStart={() => setBeforeComposition(draft())}
                onCompositionEnd={() => {
                  setBeforeComposition(undefined)
                  if (copy) edit(draft())
                }}
                onFocusIn={(event) => {
                  if (
                    event.target instanceof HTMLElement &&
                    event.target.matches('input, textarea, [role="combobox"]')
                  )
                    lastField = event.target
                }}
                class={props.studio ? "docs-studio-draft" : undefined}
                hidden={!!props.studio && !!(comparison() || conflicts())}
              >
                <Show when={!props.studio}>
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
                </Show>
                <Show
                  when={source()}
                  fallback={
                    <>
                      <p>
                        {text("Generated from ", "生成来源 ")}
                        {selected().origin?.source ?? selected().template?.id ?? selected().key}
                      </p>
                      <Choice
                        label={text("Source format", "源码格式")}
                        disabled={busy()}
                        value={format()}
                        items={[
                          { value: "overlay", label: text("Pinned overlay", "固定版本的覆盖文件") },
                          { value: "markdown", label: text("Markdown page", "Markdown 页面") },
                          { value: "mdx", label: text("MDX page", "MDX 页面") },
                          { value: "json", label: text("JSON document", "JSON 文档") },
                        ]}
                        change={(value) => {
                          setFormat(value)
                          setReview(undefined)
                        }}
                      />
                      <Show when={props.studio}>
                        <small>
                          {format() === "overlay"
                            ? text(
                                "Keep the generated page and store edits separately against this revision.",
                                "保留生成页面，将修改单独保存在基于当前版本的覆盖文件中。",
                              )
                            : text(
                                "Create a local file to replace the generated page at the same URL.",
                                "用本地文件替代生成页面，网址保持不变。",
                              )}
                        </small>
                      </Show>
                    </>
                  }
                >
                  {(loaded) => (
                    <>
                      <fieldset disabled={busy()} style="border:0;padding:0;margin:0">
                        <TemplateForm source={loaded()} draft={draft()} change={edit} />
                      </fieldset>
                      <label>
                        <FilePath value={loaded().file} />
                        <Textarea
                          ref={(node) => {
                            editor = node
                          }}
                          aria-label={text("Page source", "页面源码")}
                          onKeyDown={(event) => {
                            if (
                              !props.studio ||
                              event.repeat ||
                              event.isComposing ||
                              event.shiftKey ||
                              event.altKey ||
                              !(event.metaKey || event.ctrlKey) ||
                              event.key.toLowerCase() !== "s"
                            )
                              return
                            event.preventDefault()
                            if (dirty()) void run(preview)
                          }}
                          disabled={busy()}
                          value={draft()}
                          onValueChange={(value) => edit(value)}
                          spellcheck={false}
                        />
                      </label>
                    </>
                  )}
                </Show>
                <Show when={!props.studio}>
                  <div class="actions">
                    <Button
                      disabled={busy() || (!!source() && !dirty())}
                      onClick={() => void run(preview)}
                    >
                      Preview changes
                    </Button>
                    <Button
                      data-agent-confirm="Writes the reviewed source file"
                      disabled={busy() || !review()}
                      onClick={() => void run(save)}
                    >
                      Save reviewed changes
                    </Button>
                    <Show when={source()}>
                      <Button disabled={busy()} onClick={reload}>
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
                </Show>
              </section>
            )}
          </Show>
          <Show
            when={props.studio && busy() && (!page() || checking())}
            fallback={
              <p role={props.studio && failed() ? "alert" : "status"}>
                {busy() && !page() ? text("Opening page…", "正在打开页面…") : status()}
              </p>
            }
          >
            <Pending label={!page() ? text("Opening page…", "正在打开页面…") : status()} />
          </Show>
          <Show when={props.studio && failed() && !page()}>
            <Button
              onClick={() => {
                setBusy(true)
                setFailed(false)
                setStatus("")
                void loadPages()
              }}
            >
              {text("Retry", "重试")}
            </Button>
          </Show>
          <Show when={comparison()}>
            {(result) => (
              <section
                class={props.studio ? "docs-studio-source-review" : undefined}
                tabindex={props.studio ? -1 : undefined}
                aria-label={props.studio ? text("Source review", "源码变更") : undefined}
                ref={(node) => {
                  changes = node
                }}
              >
                <h2>{text("Source review", "源码变更")}</h2>
                <Show when={props.studio && !source()}>
                  <small>{result().file}</small>
                </Show>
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
                <For each={result().removed}>
                  {(route) => (
                    <p>
                      {text("Removed route", "移除路径")} · {route}
                    </p>
                  )}
                </For>
                <For each={result().removedSections}>
                  {(section) => (
                    <p>
                      {text("Removed section ID", "移除章节 ID")} · {section}
                    </p>
                  )}
                </For>
                <For each={result().flattenedArtifacts}>
                  {(artifact) => (
                    <p>
                      {text("Converted to static text", "已转为静态文本")} · {artifact}
                    </p>
                  )}
                </For>
                <For each={result().pages}>
                  {(item) => (
                    <Show
                      when={props.studio}
                      fallback={
                        <section>
                          <strong>{item.key}</strong>
                          <pre>{item.markdown}</pre>
                        </section>
                      }
                    >
                      <DetailDialog icon="page" wide trigger={item.key}>
                        <pre>{item.markdown}</pre>
                      </DetailDialog>
                    </Show>
                  )}
                </For>
              </section>
            )}
          </Show>
          <Show when={props.studio && page() && !conflicts()}>
            <Confirm
              open={reloading()}
              onOpenChange={setReloading}
              title={text("Reload the saved source?", "重新加载已保存的源码？")}
              description={text(
                "This replaces your unsaved edits with the file on disk.",
                "将用磁盘上的文件替换当前草稿，未保存的修改将会丢失。",
              )}
              confirm={text("Discard and reload", "放弃并重新加载")}
              destructive
              busy={busy()}
              action={reloadSource}
            />
            <div class="docs-studio-actions docs-studio-source-actions">
              <Show when={source() && page()}>
                {(target) => (
                  <DevicePreview
                    route={target().route}
                    source={() => {
                      const file = source()
                      // Pin the candidate to this file and revision for the request.
                      const initialCandidate = previewSource()
                      if (file)
                        return {
                          dirty: file.source !== initialCandidate,
                          file: file.file,
                          expected: file.revision,
                          read: () => initialCandidate,
                        }
                    }}
                  />
                )}
              </Show>
              <Show when={source()}>
                {(loaded) => (
                  <Menu
                    onAction={(id) => {
                      if (id === "download") props.studio?.download(loaded().file, draft())
                      if (id === "reload") reload()
                      if (id === "keep") keep()
                      if (id === "restore" && previous() !== undefined) edit(previous()!)
                    }}
                  >
                    <MenuTrigger
                      class="docs-studio-icon"
                      aria-label={text("Source actions", "源码操作")}
                      disabled={busy()}
                    >
                      <Icon name="more" />
                    </MenuTrigger>
                    <MenuContent
                      class="docs-control-menu docs-control-menu--actions"
                      align="start"
                      sideOffset={4}
                    >
                      <MenuItem value="download">{text("Download source", "下载源码")}</MenuItem>
                      <Show when={dirty()}>
                        <MenuItem value="keep">
                          {text("Keep draft and return", "保留草稿并返回")}
                        </MenuItem>
                      </Show>
                      <MenuItem value="reload">{text("Reload source", "重新加载源码")}</MenuItem>
                      <Show when={previous() !== undefined && !dirty()}>
                        <MenuItem value="restore">
                          {text("Restore previous text", "恢复上次保存前的文本")}
                        </MenuItem>
                      </Show>
                    </MenuContent>
                  </Menu>
                )}
              </Show>
              <Show
                when={comparison()}
                fallback={
                  <>
                    <Show when={dirty()}>
                      <Button
                        disabled={busy()}
                        onClick={() => {
                          const value = draft()
                          edit(source()!.source)
                          setDiscarded(value)
                        }}
                      >
                        <ActionLabel
                          full={text("Discard edits", "放弃修改")}
                          short={text("Discard", "放弃")}
                        />
                      </Button>
                    </Show>
                    <Show when={discarded() !== undefined}>
                      <Button disabled={busy()} onClick={() => edit(discarded()!)}>
                        <ActionLabel
                          full={text("Undo discard", "撤销放弃")}
                          short={text("Undo", "撤销")}
                        />
                      </Button>
                    </Show>
                    <Button
                      data-variant="solid"
                      disabled={busy() || (!!source() && !dirty())}
                      onClick={() => void run(preview)}
                    >
                      {busy() ? (
                        text("Checking…", "正在检查…")
                      ) : (
                        <ActionLabel
                          full={text("Preview changes", "预览修改")}
                          short={text("Preview", "预览")}
                        />
                      )}
                    </Button>
                  </>
                }
              >
                <Button disabled={busy() && !checking()} onClick={backToDraft}>
                  {text("Edit draft", "继续修改")}
                </Button>
                <Show when={review()}>
                  <Button
                    data-agent-confirm={text(
                      "Writes the reviewed source file",
                      "写入已审阅的源文件",
                    )}
                    data-variant="solid"
                    disabled={busy()}
                    onClick={() => void run(save)}
                  >
                    {busy() ? (
                      text("Saving…", "正在保存…")
                    ) : (
                      <ActionLabel
                        full={text("Save reviewed changes", "保存已审阅的修改")}
                        short={text("Save changes", "保存修改")}
                      />
                    )}
                  </Button>
                </Show>
              </Show>
            </div>
          </Show>
        </div>
      </div>
    </>
  )
}
