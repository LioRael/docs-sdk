import { SidebarEditor } from "./edit-sidebar.tsx"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { createSignal, onCleanup, Show, untrack } from "solid-js"

import { mountIslandsCaret } from "./caret-presentation.ts"
import { mountDocumentSurface, type EditSource } from "./headless.ts"
import { mountEditingHeadingDecoration } from "./heading-decoration.ts"

type Request = <T>(operation: string, payload: unknown) => Promise<T>

export function openPageEditor(request: Request, close: () => void, host: HTMLElement) {
  const article = document.querySelector<HTMLElement>("#main")
  if (!article) return
  const route = location.pathname
  const container = document.createElement("div")
  container.className = "docs-dev-page-edit"
  host.append(container)
  const dirty = { current: () => false }
  let deferred = false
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
        finish={(reload) => {
          if (reload || deferred) {
            // Keep one surface until the refreshed document commits. Do not
            // expose Edit page against the previous article mid-navigation.
            dirty.current = () => false
            location.reload()
          } else close()
        }}
      />
    ),
    container,
  )
  return () => {
    guard.abort()
    dispose()
    container.remove()
  }
}

function PageEditor(props: {
  article: HTMLElement
  request: Request
  route: string
  dirty: { current: () => boolean }
  finish(reload?: boolean): void
}) {
  const [source, setSource] = createSignal<EditSource>()
  const [isDirty, setDirty] = createSignal(false)
  const [status, setStatus] = createSignal("Loading local source…")
  const [busy, setBusy] = createSignal(false)
  const [editable, setEditable] = createSignal(false)
  let surface: ReturnType<typeof mountDocumentSurface>
  let disposeCaret: (() => void) | undefined
  let disposeHeadingDecoration: (() => void) | undefined
  let closed = false
  onCleanup(() => {
    closed = true
    disposeCaret?.()
    disposeHeadingDecoration?.()
    surface?.dispose()
  })
  untrack(() => (props.dirty.current = isDirty))

  function failure(error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error))
  }

  const loadSource = untrack(() =>
    props.request<EditSource>("inline-source", { route: props.route }),
  )
  void loadSource.then((current) => {
    if (closed) return
    surface = mountDocumentSurface(props.article, current, {
      change: setDirty,
      notice: setStatus,
      busy,
    })
    if (surface) {
      disposeHeadingDecoration = mountEditingHeadingDecoration(props.article)
      disposeCaret = mountIslandsCaret(props.article)
    }
    setEditable(!!surface)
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
    let candidate: string | undefined
    try {
      candidate = surface?.draft()
    } catch (error) {
      failure(error)
      return
    }
    if (candidate === undefined) return
    if (candidate === current.source) {
      setDirty(false)
      setStatus("")
      return
    }
    const edit = { file: current.file, expected: current.revision, candidate }
    setBusy(true)
    setStatus("Checking the document…")
    try {
      const { review } = await props.request<{ review: string }>("preview", edit)
      setStatus("Saving and updating the page…")
      await props.request("apply", { ...edit, review })
      props.finish(true)
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }

  const shortcuts = new AbortController()
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "s" ||
        (event.target instanceof Element && event.target.closest("input, textarea, select"))
      )
        return
      event.preventDefault()
      void save()
    },
    { signal: shortcuts.signal },
  )
  onCleanup(() => shortcuts.abort())

  return (
    <section aria-label="Edit page" class="docs-dev-page-editor">
      <div class="docs-dev-page-edit-summary">
        <div class="docs-dev-page-edit-heading">
          <span>Editing page</span>
          <Show when={source()}>
            <small>
              {editable()
                ? "Click text to edit. Complex blocks stay read-only."
                : "This page has no editable plain text."}{" "}
              <Show when={!isDirty() && !editable()}>
                <a href="/__docs/workbench"> Open Workbench</a>
              </Show>
            </small>
          </Show>
        </div>
        <div class="docs-dev-page-edit-actions">
          <Button disabled={busy()} onClick={() => props.finish(isDirty())}>
            {isDirty() ? "Discard" : "Close"}
          </Button>
          <Button data-variant="solid" disabled={busy() || !isDirty()} onClick={() => void save()}>
            Save page
          </Button>
        </div>
      </div>
      <Show when={status()}>
        <p role="status">{status()}</p>
      </Show>
      <Show
        when={Array.from(document.querySelectorAll('[data-docs-nav="sidebar"]')).some((node) =>
          node.querySelector('a[aria-current="page"]'),
        )}
      >
        <SidebarEditor
          request={props.request}
          route={props.route}
          rename={() => surface?.focusTitle() ?? false}
        />
      </Show>
    </section>
  )
}
