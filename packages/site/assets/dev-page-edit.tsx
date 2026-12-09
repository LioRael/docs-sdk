import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import { Textarea } from "@ui-sdk/solid/textarea"
import { createMemo, createSignal, onCleanup, Show } from "solid-js"

type FieldTarget = { range: readonly [number, number]; value: string; syntax: "yaml" | "heading" }
interface EditSource {
  file: string
  source: string
  revision: string
  bodyStart: number
  title?: FieldTarget
  description?: FieldTarget
}
type Request = <T>(operation: string, payload: unknown) => Promise<T>

export function openPageEditor(request: Request, close: () => void) {
  const article = document.querySelector("#main")
  if (!article) return
  const route = location.pathname
  const container = document.createElement("div")
  container.className = "docs-dev-tools docs-dev-page-edit"
  article.prepend(container)
  let deferred = false
  const reanchor = new MutationObserver(() => {
    const main = document.querySelector("#main")
    if (main && container.parentElement !== main) main.prepend(container)
  })
  reanchor.observe(document.body, { subtree: true, childList: true })
  const dirty = { current: () => false }
  const guard = new AbortController()
  const { signal } = guard
  window.addEventListener(
    "beforeunload",
    (event) => {
      if (dirty.current()) event.preventDefault()
    },
    { signal },
  )
  // Do not discard the editor on a background publication, even if an IDE
  // just changed the same page. The old revision stays pinned until save/cancel.
  window.addEventListener(
    "docs:dev-update",
    (event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      const update = event as CustomEvent<{ done(result: Promise<string | undefined>): void }>
      update.detail.done(Promise.resolve(undefined))
      deferred = true
    },
    { capture: true, signal },
  )
  const dispose = render(
    () => (
      <PageEditor
        article={article}
        request={request}
        route={route}
        dirty={dirty}
        finish={() => {
          close()
          if (deferred) location.reload()
        }}
      />
    ),
    container,
  )
  container.querySelector("h2")?.focus()
  container.scrollIntoView({ block: "nearest" })
  return () => {
    reanchor.disconnect()
    guard.abort()
    dispose()
    container.remove()
  }
}

function inlineField(
  article: Element,
  key: string,
  label: string,
  target: FieldTarget | undefined,
  update: (value: string) => void,
) {
  if (!target) return
  // Match the existing title/lead region. A custom layout or home hero can
  // render different data, so fall back to the dedicated inputs if ambiguous.
  const selector = key === "title" ? "h1" : '.article-lead, [data-slot="docs-title"] .intro'
  const matches = Array.from(article.querySelectorAll<HTMLElement>(selector)).filter(
    (node) =>
      !node.closest('header.hero, header.article-head:not([data-slot="docs-title"])') &&
      !node.children.length &&
      node.textContent === target.value,
  )
  if (matches.length !== 1) return
  const node = matches[0]!
  node.dataset.docsEditorField = key
  const original = Array.from(node.childNodes, (child) => child.cloneNode(true))
  node.contentEditable = "plaintext-only"
  node.setAttribute("role", "textbox")
  node.setAttribute("aria-label", label)
  const controller = new AbortController()
  const { signal } = controller
  node.addEventListener(
    "beforeinput",
    (event) => {
      if (["insertParagraph", "insertLineBreak"].includes(event.inputType)) event.preventDefault()
    },
    { signal },
  )
  node.addEventListener("input", () => update((node.innerText ?? "").replace(/[\r\n]+/g, " ")), {
    signal,
  })
  return () => {
    controller.abort()
    delete node.dataset.docsEditorField
    node.removeAttribute("contenteditable")
    node.removeAttribute("role")
    node.removeAttribute("aria-label")
    node.replaceChildren(...original)
  }
}

function PageEditor(props: {
  article: Element
  request: Request
  route: string
  dirty: { current: () => boolean }
  finish(): void
}) {
  const [source, setSource] = createSignal<EditSource>()
  const [inlineTitle, setInlineTitle] = createSignal(false)
  const [inlineDescription, setInlineDescription] = createSignal(false)
  const inlineCleanup: (() => void)[] = []
  let closed = false
  onCleanup(() => {
    closed = true
    for (const cleanup of inlineCleanup) cleanup()
  })
  const [title, setTitle] = createSignal("")
  const [description, setDescription] = createSignal("")
  const [body, setBody] = createSignal("")
  const [status, setStatus] = createSignal("Loading local source…")
  const [busy, setBusy] = createSignal(false)
  const originalBody = () => source()?.source.slice(source()?.bodyStart) ?? ""
  const normalize = (text: string) => text.replace(/\r\n/g, "\n")
  const canEditBody = () =>
    !originalBody().replace(/\r\n/g, "").includes("\r") &&
    !(originalBody().includes("\r\n") && originalBody().replace(/\r\n/g, "").includes("\n"))

  const isDirty = createMemo(
    () =>
      !!source() &&
      (title() !== (source()?.title?.value ?? "") ||
        description() !== (source()?.description?.value ?? "") ||
        body() !== normalize(originalBody())),
  )
  props.dirty.current = isDirty
  function failure(error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error))
  }

  void props.request<EditSource>("inline-source", { route: props.route }).then((current) => {
    if (closed) return
    setTitle(current.title?.value ?? "")
    setDescription(current.description?.value ?? "")
    setBody(normalize(current.source.slice(current.bodyStart)))
    const restoreTitle = inlineField(props.article, "title", "Title", current.title, (value) => {
      setTitle(value)
    })
    const restoreDescription = inlineField(
      props.article,
      "description",
      "Description",
      current.description,
      (value) => {
        setDescription(value)
      },
    )
    if (restoreTitle) inlineCleanup.push(restoreTitle)
    if (restoreDescription) inlineCleanup.push(restoreDescription)
    setInlineTitle(restoreTitle !== undefined)
    setInlineDescription(restoreDescription !== undefined)
    setSource(current)
    setStatus("")
  }, failure)

  async function save() {
    const current = source()
    if (!current || busy() || !isDirty()) return
    if (location.pathname !== props.route) {
      setStatus("Return to the edited page before saving this draft.")
      return
    }
    const fields = [
      { target: current.title, text: title() },
      { target: current.description, text: description() },
    ].flatMap(({ target, text }) =>
      target && text !== target.value ? [{ range: target.range, text, syntax: target.syntax }] : [],
    )
    let candidate = current.source
    if (canEditBody() && body() !== normalize(originalBody())) {
      const text = originalBody().includes("\r\n") ? body().replace(/\n/g, "\r\n") : body()
      const prefix = candidate.slice(0, current.bodyStart)
      const separator =
        text && prefix && !prefix.endsWith("\n") && !text.startsWith("\n")
          ? prefix.includes("\r\n")
            ? "\r\n"
            : "\n"
          : ""
      candidate = prefix + separator + text
    }
    for (const {
      range: [from, to],
      text,
      syntax,
    } of fields.sort((a, b) => b.range[0] - a.range[0])) {
      if (syntax === "heading" && (!text.trim() || /[`\r\n]|#\s*$/.test(text))) {
        setStatus("Use a plain-text title without backticks or a trailing hash.")
        return
      }
      const replacement = syntax === "heading" ? text.trim() : JSON.stringify(text)
      candidate = candidate.slice(0, from) + replacement + candidate.slice(to)
    }
    const edit = { file: current.file, expected: current.revision, candidate }
    const fieldsInCanvas = props.article.querySelectorAll<HTMLElement>(
      '[data-docs-editor-field][contenteditable="plaintext-only"]',
    )
    for (const node of fieldsInCanvas) node.contentEditable = "false"
    setBusy(true)
    setStatus("Checking the document…")
    try {
      const { review } = await props.request<{ review: string }>("preview", edit)
      await props.request("apply", { ...edit, review })
      props.dirty.current = () => false
      props.finish()
    } catch (error) {
      failure(error)
      for (const node of fieldsInCanvas) node.contentEditable = "plaintext-only"
      setBusy(false)
    }
  }

  return (
    <section class="docs-dev-page-editor" aria-labelledby="docs-dev-page-edit-title">
      <header>
        <h2 id="docs-dev-page-edit-title" tabindex={-1}>
          Edit page
        </h2>
        <Show when={source()}>{(current) => <small>{current().file}</small>}</Show>
      </header>
      <Show when={source()}>
        <Show when={inlineTitle() || inlineDescription()}>
          <p>
            Click the{" "}
            {inlineTitle() && inlineDescription()
              ? "title or description"
              : inlineTitle()
                ? "title"
                : "description"}{" "}
            below to edit it in place.
          </p>
        </Show>
        <Show when={source()?.title && !inlineTitle()}>
          <Field class="docs-dev-field">
            <FieldLabel>Title</FieldLabel>
            <Input
              value={title()}
              readonly={busy()}
              onValueChange={(value) => {
                setTitle(value)
              }}
            />
          </Field>
        </Show>
        <Show when={source()?.description && !inlineDescription()}>
          <Field class="docs-dev-field">
            <FieldLabel>Description</FieldLabel>
            <Input
              value={description()}
              readonly={busy()}
              onValueChange={(value) => {
                setDescription(value)
              }}
            />
          </Field>
        </Show>
        <Show
          when={canEditBody()}
          fallback={
            <p>
              Mixed line endings: edit the body in <a href="/__docs/workbench">Workbench</a> to
              preserve formatting.
            </p>
          }
        >
          <Field class="docs-dev-field">
            <FieldLabel>Markdown body</FieldLabel>
            <Textarea
              value={body()}
              rows={9}
              readonly={busy()}
              spellcheck={false}
              onValueChange={(value) => {
                setBody(value)
              }}
            />
          </Field>
        </Show>
      </Show>
      <div class="docs-dev-page-edit-actions">
        <Button disabled={busy()} onClick={props.finish}>
          {isDirty() ? "Discard draft" : "Close"}
        </Button>
        <Button data-variant="solid" disabled={busy() || !isDirty()} onClick={() => void save()}>
          Save page
        </Button>
      </div>
      <p role="status">{status()}</p>
    </section>
  )
}
