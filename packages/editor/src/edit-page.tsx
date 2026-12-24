import { Tooltip, TooltipContent, TooltipTrigger, TooltipShortcut } from "@ui-sdk/solid/tooltip"
import { TableBar } from "./table-bar.tsx"
import { mountMediaFields } from "./media-fields.tsx"
import { FormatBar } from "./format-bar.tsx"
import { selectionToolbar } from "./selection-toolbar.ts"
import { SidebarEditor } from "./edit-sidebar.tsx"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import { createSignal, onCleanup, Show, untrack } from "solid-js"

import { mountCodeHighlights } from "./code-highlights.ts"
import { mountIslandsCaret } from "./caret-presentation.ts"
import { mountDocumentSurface, type EditSource, type FormatState } from "./headless.ts"
import { mountEditingHeadingDecoration } from "./heading-decoration.ts"

type Request = <T>(operation: string, payload: unknown) => Promise<T>

export function openPageEditor(
  request: Request,
  close: () => void,
  host: HTMLElement,
  refreshSidebar = (route: string) => location.assign(route),
  ready?: () => void,
  followPage = false,
) {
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
  let notify = ready
  function notifyReady() {
    const complete = notify
    notify = undefined
    complete?.()
  }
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
        refreshSidebar={refreshSidebar}
        ready={notifyReady}
        followPage={followPage}
        close={close}
        finish={(outcome) => {
          if (outcome !== "exit" || deferred) {
            // Keep one surface until the refreshed document commits. Do not
            // expose Edit page against the previous article mid-navigation.
            dirty.current = () => false
            if (followPage && outcome === "saved") refreshSidebar(route)
            else location.reload()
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
    notifyReady()
  }
}

function PageEditor(props: {
  article: HTMLElement
  request: Request
  route: string
  dirty: { current: () => boolean }
  followPage: boolean
  close(): void
  refreshSidebar(route: string): void
  ready?(): void
  finish(outcome: "saved" | "exit" | "discard"): void
}) {
  const [source, setSource] = createSignal<EditSource>()
  const [isDirty, setDirty] = createSignal(false)
  const [status, setStatus] = createSignal("Loading local source…")
  const [saving, setBusy] = createSignal(false)
  const [sidebarWriting, setSidebarWriting] = createSignal(false)
  const [sidebarDraft, setSidebarDraft] = createSignal(false)
  const [layoutWriting, setLayoutWriting] = createSignal(false)
  const busy = () => saving() || sidebarWriting() || sidebarDraft() || layoutWriting()
  const [editable, setEditable] = createSignal(false)
  const [cjk, setCjk] = createSignal(false)
  const [typewriter, setTypewriter] = createSignal<boolean>()
  const [formats, setFormats] = createSignal<FormatState>({})
  let surface: ReturnType<typeof mountDocumentSurface>
  let media: ReturnType<typeof mountMediaFields>
  let caret: ReturnType<typeof mountIslandsCaret>
  let disposeHeadingDecoration: (() => void) | undefined
  let disposeCodeHighlights: (() => void) | undefined
  let toolbar: ReturnType<typeof selectionToolbar> | undefined
  let closed = false
  onCleanup(() => {
    closed = true
    props.article.removeAttribute("data-docs-editor-cjk")
    toolbar?.dispose()
    disposeCodeHighlights?.()
    caret?.dispose()
    disposeHeadingDecoration?.()
    surface?.dispose()
    media?.dispose()
  })
  untrack(() => (props.dirty.current = isDirty))

  function failure(error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error))
  }

  const loadSource = untrack(() =>
    props.request<EditSource | { unavailable: string }>("inline-source", {
      route: props.route,
      ...(props.followPage && { probe: true }),
    }),
  )
  void loadSource
    .then((current) => {
      if (closed) return
      if ("unavailable" in current) {
        setStatus(current.unavailable)
        return
      }
      media = mountMediaFields(props.article, current, busy)
      surface = mountDocumentSurface(props.article, current, {
        mediaChanges: media?.changes,
        change: setDirty,
        notice: setStatus,
        busy,
        formatState(state) {
          setFormats(state)
          toolbar?.schedule()
        },
      })
      if (surface) {
        disposeCodeHighlights = mountCodeHighlights(props.article)
        caret = mountIslandsCaret(props.article, setTypewriter)
        disposeHeadingDecoration = mountEditingHeadingDecoration(props.article, () => {
          caret?.reposition()
          toolbar?.schedule()
        })
      }
      setEditable(!!surface)
      setSource(current)
      setStatus("")
    })
    .catch(failure)
    .finally(() => props.ready?.())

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
      props.finish("saved")
    } catch (error) {
      failure(error)
      setBusy(false)
    }
  }

  const shortcuts = new AbortController()
  window.addEventListener(
    "docs:before-layout-write",
    (event) => {
      if (isDirty() || busy() || surface?.composing) event.preventDefault()
    },
    { signal: shortcuts.signal },
  )
  window.addEventListener(
    "docs:layout-writing",
    (event) => {
      setLayoutWriting((event as CustomEvent<boolean>).detail === true)
    },
    { signal: shortcuts.signal },
  )
  window.addEventListener(
    "docs:before-page-change",
    (event) => {
      if (!isDirty() && !busy() && !surface?.composing) {
        if (!props.followPage) props.close()
        return
      }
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
        (event.target instanceof Element &&
          event.target.closest("input, textarea, select") &&
          !event.target.closest("[data-docs-editor-media-fields]"))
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
      <Show when={status()}>
        <p role="status" class="docs-dev-page-edit-notice">
          {status()}
        </p>
      </Show>
      <Show when={source() && !editable()}>
        <p class="docs-dev-page-edit-notice">
          This page has no editable text.{" "}
          <Show when={!props.followPage} fallback="Open Studio for source options.">
            <a href="/__docs/workbench">Open Workbench</a>
          </Show>
        </p>
      </Show>
      <Show when={editable() && source()?.emptyBody && !isDirty() && !status()}>
        <p class="docs-dev-page-edit-notice">Press Enter after the title to start writing.</p>
      </Show>
      <div class="docs-dev-page-edit-actions">
        <Tooltip type="description" closeDelay={120}>
          <Button
            render={(trigger) => <TooltipTrigger {...trigger} />}
            class="docs-dev-mode"
            data-active=""
            data-docs-finish-edit=""
            aria-label={isDirty() ? "Discard" : "Exit Edit mode"}
            disabled={busy()}
            onClick={() => props.finish(isDirty() ? "discard" : "exit")}
          >
            <span class="docs-dev-mode-indicator" aria-hidden="true" />
            {isDirty() ? "Discard" : "Edit"}
          </Button>
          <TooltipContent sideOffset={8}>
            {isDirty() ? "Discard changes and exit Edit mode" : "Exit Edit mode"}
          </TooltipContent>
        </Tooltip>
        <Show when={typewriter() !== undefined}>
          <Tooltip type="description" closeDelay={120}>
            <Button
              render={(trigger) => <TooltipTrigger {...trigger} />}
              aria-label="Typewriter mode"
              aria-pressed={typewriter() ? "true" : "false"}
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
            <TooltipContent sideOffset={8}>
              Typewriter mode · Keep the current line centered
            </TooltipContent>
          </Tooltip>
        </Show>
        <Show when={editable()}>
          <Tooltip type="description" closeDelay={120}>
            <Button
              render={(trigger) => <TooltipTrigger {...trigger} />}
              aria-label="CJK typography"
              aria-pressed={cjk() ? "true" : "false"}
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
            <TooltipContent sideOffset={8}>
              CJK typography · Full-width punctuation and spacing between scripts
            </TooltipContent>
          </Tooltip>
          <div
            ref={(element: HTMLDivElement) => {
              toolbar = selectionToolbar(props.article, element)
            }}
            class="docs-dev-selection-tools docs-dev-edit-popover"
            data-docs-editor-format=""
            popover="manual"
            role="group"
            aria-label="Format selection"
          >
            <FormatBar
              floating
              state={formats()}
              busy={busy()}
              toggle={(kind) => surface?.toggleFormat(kind)}
            />
          </div>
          <Show when={source()?.tables?.length}>
            <TableBar
              article={props.article}
              busy={busy()}
              edit={(cell, action) => surface?.editTable(cell, action)}
            />
          </Show>
          <FormatBar
            state={formats()}
            busy={busy()}
            toggle={(kind) => surface?.toggleFormat(kind)}
          />
        </Show>
        <Tooltip type="description" closeDelay={120} shortcut="mod+s">
          <Button
            render={(trigger) => <TooltipTrigger {...trigger} />}
            aria-label="Save page"
            data-variant="solid"
            disabled={busy() || !isDirty()}
            onClick={() => void save()}
          >
            Save
          </Button>
          <TooltipContent sideOffset={8}>
            Save page <TooltipShortcut />
          </TooltipContent>
        </Tooltip>
      </div>
      <Show when={source()}>
        <SidebarEditor
          request={props.request}
          blocked={() => isDirty() || saving() || (surface?.composing ?? false)}
          setWriting={setSidebarWriting}
          setDrafting={setSidebarDraft}
          refresh={props.refreshSidebar}
        />
      </Show>
    </section>
  )
}
