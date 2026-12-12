import { selectionToolbar } from "./selection-toolbar.ts"
import { SidebarEditor } from "./edit-sidebar.tsx"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { createSignal, onCleanup, Show, untrack } from "solid-js"

import { mountIslandsCaret } from "./caret-presentation.ts"
import { mountDocumentSurface, type EditSource, type FormatState } from "./headless.ts"
import { mountEditingHeadingDecoration } from "./heading-decoration.ts"

type Request = <T>(operation: string, payload: unknown) => Promise<T>

export function openPageEditor(request: Request, close: () => void, host: HTMLElement) {
  const main = document.querySelector<HTMLElement>("#main")
  if (!main) return
  // React's default layout wraps the authored sections in a semantic article
  // inside the main landmark. Keep the edit root at the document, not its shell.
  const article =
    main.children.length === 1 && main.firstElementChild?.matches("article:has(> section[id])")
      ? (main.firstElementChild as HTMLElement)
      : main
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
  window.addEventListener(
    "docs:before-dev-update-commit",
    (event) => {
      event.preventDefault()
      deferred = true
    },
    { signal },
  )
  const dispose = render(
    () => (
      <PageEditor
        article={article}
        request={request}
        route={route}
        dirty={dirty}
        close={close}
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
  close(): void
  finish(reload?: boolean): void
}) {
  const [source, setSource] = createSignal<EditSource>()
  const [isDirty, setDirty] = createSignal(false)
  const [status, setStatus] = createSignal("Loading local source…")
  const [busy, setBusy] = createSignal(false)
  const [editable, setEditable] = createSignal(false)
  const [cjk, setCjk] = createSignal(false)
  const [typewriter, setTypewriter] = createSignal<boolean>()
  const [formats, setFormats] = createSignal<FormatState>({})
  let surface: ReturnType<typeof mountDocumentSurface>
  let caret: ReturnType<typeof mountIslandsCaret>
  let disposeHeadingDecoration: (() => void) | undefined
  let toolbar: ReturnType<typeof selectionToolbar> | undefined
  let closed = false
  onCleanup(() => {
    closed = true
    props.article.removeAttribute("data-docs-editor-cjk")
    toolbar?.dispose()
    caret?.dispose()
    disposeHeadingDecoration?.()
    surface?.dispose()
  })
  untrack(() => (props.dirty.current = isDirty))

  function currentPageHint() {
    return source()?.emptyBody && editable()
      ? "Press Enter after the title to start writing."
      : "Click text to edit. Complex blocks stay read-only."
  }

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
      formatState(state) {
        setFormats(state)
        toolbar?.schedule()
      },
    })
    if (surface) {
      caret = mountIslandsCaret(props.article, setTypewriter)
      disposeHeadingDecoration = mountEditingHeadingDecoration(props.article, () => {
        caret?.reposition()
        toolbar?.schedule()
      })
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
      // A stale rendered draft can fail local serialization as well. If the
      // source moved, report that conflict first and leave the draft in place.
      setBusy(true)
      try {
        const latest = await props.request<Pick<EditSource, "revision">>("inline-source", {
          route: props.route,
        })
        if (latest.revision !== current.revision)
          setStatus("The source changed. Reload it before editing.")
        else failure(error)
      } catch {
        failure(error)
      } finally {
        setBusy(false)
      }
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
    "docs:before-page-change",
    (event) => {
      if (!isDirty() && !busy() && !surface?.composing) return props.close()
      event.preventDefault()
      setStatus("Save or discard your changes before leaving this page.")
    },
    { signal: shortcuts.signal },
  )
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
              {editable() ? currentPageHint() : "This page has no editable text."}{" "}
              <Show when={!isDirty() && !editable()}>
                <a href="/__docs/workbench"> Open Workbench</a>
              </Show>
            </small>
          </Show>
        </div>
        <div class="docs-dev-page-edit-actions">
          <Show when={typewriter() !== undefined}>
            <Button
              aria-label="Typewriter mode"
              aria-pressed={typewriter() ? "true" : "false"}
              title="Typewriter mode · Keep the current line centered"
              disabled={busy()}
              onPointerDown={(event) => {
                if (event.button === 0) event.preventDefault()
              }}
              onClick={() => caret?.toggleTypewriter()}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-width="1.5"
                fill="none"
              >
                <path d="M4 3h8M4 13h8" opacity=".55" />
                <path d="M1 6.5 2.5 8 1 9.5M5 8h9" />
              </svg>
            </Button>
          </Show>
          <Show when={editable()}>
            <Button
              aria-label="CJK typography"
              aria-pressed={cjk() ? "true" : "false"}
              title="CJK typography · Use full-width punctuation and space mixed scripts"
              disabled={busy()}
              onPointerDown={(event) => {
                if (event.button === 0) event.preventDefault()
              }}
              onClick={() => {
                setCjk(props.article.toggleAttribute("data-docs-editor-cjk"))
                caret?.reposition()
              }}
            >
              <span aria-hidden="true">文</span>
            </Button>
            <div
              ref={(element: HTMLDivElement) => {
                toolbar = selectionToolbar(props.article, element)
              }}
              class="docs-dev-editor-format docs-dev-selection-tools"
              data-docs-editor-format=""
              popover="manual"
              role="group"
              aria-label="Format selection"
            >
              {(["bold", "italic", "strikeThrough"] as const).map((kind) => {
                const label =
                  kind === "bold" ? "Bold" : kind === "italic" ? "Italic" : "Strike through"
                return (
                  <Button
                    aria-label={label + " selection"}
                    title={label}
                    aria-pressed={
                      formats()[kind] === "mixed" ? "mixed" : formats()[kind] ? "true" : "false"
                    }
                    disabled={busy() || formats()[kind] === undefined}
                    onPointerDown={(event) => {
                      if (event.button === 0) event.preventDefault()
                    }}
                    onClick={() => surface?.toggleFormat(kind)}
                  >
                    {kind === "bold" ? <b>B</b> : kind === "italic" ? <i>I</i> : <s>S</s>}
                  </Button>
                )
              })}
            </div>
            <div
              class="docs-dev-editor-format"
              role="group"
              aria-label="Text formatting"
              data-docs-editor-format=""
            >
              <Button
                aria-label="Bold"
                aria-pressed={
                  formats().bold === "mixed" ? "mixed" : formats().bold ? "true" : "false"
                }
                aria-keyshortcuts="Meta+B Control+B"
                title="Bold (⌘B / Ctrl+B)"
                disabled={busy() || formats().bold === undefined}
                onPointerDown={(event) => {
                  if (event.button === 0) event.preventDefault()
                }}
                onClick={() => surface?.toggleFormat("bold")}
              >
                <b aria-hidden="true">B</b>
              </Button>
              <Button
                aria-label="Italic"
                aria-pressed={
                  formats().italic === "mixed" ? "mixed" : formats().italic ? "true" : "false"
                }
                aria-keyshortcuts="Meta+I Control+I"
                title="Italic (⌘I / Ctrl+I)"
                disabled={busy() || formats().italic === undefined}
                onPointerDown={(event) => {
                  if (event.button === 0) event.preventDefault()
                }}
                onClick={() => surface?.toggleFormat("italic")}
              >
                <i aria-hidden="true">I</i>
              </Button>
            </div>
          </Show>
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
