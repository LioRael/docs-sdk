import { Tooltip, TooltipContent, TooltipTrigger, TooltipShortcut } from "@ui-sdk/solid/tooltip"
import { TableBar } from "./table-bar.tsx"
import { mountMediaFields } from "./media-fields.tsx"
import { FormatBar } from "./format-bar.tsx"
import { selectionToolbar } from "./selection-toolbar.ts"
import { SidebarEditor } from "./edit-sidebar.tsx"
import { render } from "@solidjs/web"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/solid/alert-dialog"
import { Button } from "@ui-sdk/solid/button"
import { createSignal, onCleanup, Show, untrack } from "solid-js"

import { mountCodeHighlights } from "./code-highlights.ts"
import { mountIslandsCaret } from "./caret-presentation.ts"
import { mountDocumentSurface, type EditSource, type FormatState } from "./headless.ts"
import { mountEditingHeadingDecoration } from "./heading-decoration.ts"
import { restoreParagraphPaint } from "./markdown-input.ts"

type Request = <T>(operation: string, payload: unknown) => Promise<T>

type Studio = {
  text(english: string, chinese: string): string
  draft?(
    value?: {
      dirty: boolean
      editor: {
        file: string
        revision: string
        original: string
        read(): string | undefined
        restore(candidate: string): boolean
        transfer(): void
        append(node: HTMLElement, parts: (string | { code: string })[]): boolean
      }
    },
    action?: "keep" | "clear" | "conflict",
  ): boolean | void
}

export function openPageEditor(
  request: Request,
  close: () => void,
  host: HTMLElement,
  refreshSidebar = (route: string) => location.assign(route),
  ready?: () => void,
  studio?: Studio,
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
        studio={studio}
        close={close}
        finish={(outcome) => {
          if (outcome !== "exit" || deferred) {
            // Keep one surface until the refreshed document commits. Do not
            // expose Edit page against the previous article mid-navigation.
            dirty.current = () => false
            if (studio && outcome === "saved") refreshSidebar(route)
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
  studio?: Studio
  close(): void
  refreshSidebar(route: string): void
  ready?(): void
  finish(outcome: "saved" | "exit" | "discard"): void
}) {
  const text = untrack(() => props.studio?.text) ?? ((english: string) => english)
  const [confirmExit, setConfirmExit] = createSignal(false)
  const [source, setSource] = createSignal<EditSource>()
  const [isDirty, setDirty] = createSignal(false)
  const [readOnly, setReadOnly] = createSignal("")
  const [status, setStatus] = createSignal(text("Loading local source…", "正在加载本地源码…"))
  const [saving, setBusy] = createSignal(false)
  const [sidebarWriting, setSidebarWriting] = createSignal(false)
  const [sidebarDraft, setSidebarDraft] = createSignal(false)
  const [layoutWriting, setLayoutWriting] = createSignal(false)
  const busy = () =>
    confirmExit() || saving() || sidebarWriting() || sidebarDraft() || layoutWriting()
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
  const publish = untrack(() => props.studio?.draft)
  let latestEditor: object | undefined
  function changed(dirty: boolean, current = source()) {
    setDirty(dirty)
    if (!current || !surface || !publish) return
    const editor: NonNullable<Parameters<typeof publish>[0]>["editor"] = {
      file: current.file,
      revision: current.revision,
      original: current.source,
      read: () => (surface?.composing ? undefined : surface?.draft()),
      restore(candidate) {
        if (closed || isDirty() || busy() || !surface || surface.composing) return false
        return surface.restore(candidate)
      },
      transfer() {
        setDirty(false)
        publish(undefined, "clear")
      },
      append(node, parts) {
        if (
          closed ||
          isDirty() ||
          busy() ||
          surface?.composing ||
          !props.article.contains(node) ||
          !node.matches('p[data-docs-editor-field="paragraph"]')
        )
          return false
        // One native edit keeps Undo and Redo in the same history as typing.
        // Source-derived identifiers enter the DOM as text only.
        const fragment = document.createElement("span")
        for (const part of parts) {
          // Preserve leading separation through insertHTML whitespace folding.
          // The editor normalizes nonbreaking spaces back to source spaces.
          if (typeof part === "string")
            fragment.append(fragment.firstChild ? part : part.replace(/^ /, "\u00a0"))
          else {
            const code = document.createElement("code")
            code.textContent = part.code
            fragment.append(code)
          }
        }
        props.article.focus({ preventScroll: true })
        document.getSelection()?.collapse(node, node.childNodes.length)
        const inserted = document.execCommand("insertHTML", false, fragment.innerHTML)
        if (!inserted) return false
        restoreParagraphPaint(node)
        try {
          if (surface && surface.draft() !== current.source) return true
        } catch {
          // Roll back an unsupported browser insertion, keeping the original draft.
        }
        document.execCommand("undo")
        return false
      },
    }
    latestEditor = editor
    publish({ dirty, editor })
  }
  onCleanup(() => {
    closed = true
    publish?.()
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
      ...(props.studio && { probe: true }),
    }),
  )
  void loadSource
    .then((current) => {
      if (closed) return
      if ("unavailable" in current) {
        setReadOnly(text(current.unavailable, "此页面只读。可在 Studio 中查看源码选项。"))
        setStatus("")
        return
      }
      media = mountMediaFields(props.article, current, busy)
      surface = mountDocumentSurface(props.article, current, {
        mediaChanges: media?.changes,
        change: changed,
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
      changed(false, current)
      setStatus("")
    })
    .catch(failure)
    .finally(() => props.ready?.())

  async function save() {
    const current = source()
    if (!current || busy() || !isDirty()) return
    if (location.pathname !== props.route) {
      setStatus(
        text("Return to the edited page before saving this draft.", "请返回正在编辑的页面后保存。"),
      )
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
          setStatus(
            text(
              "The source changed. Reload it before editing.",
              "源码已有更新，请重新加载后再编辑。",
            ),
          )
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
      changed(false)
      setStatus("")
      return
    }
    const edit = { file: current.file, expected: current.revision, candidate }
    setBusy(true)
    setStatus(text("Checking the document…", "正在检查文档…"))
    try {
      const { review } = await props.request<{ review: string }>("preview", edit)
      setStatus(text("Saving and updating the page…", "正在保存并刷新页面…"))
      await props.request("apply", { ...edit, review })
      publish?.(undefined, "clear")
      props.finish("saved")
    } catch (error) {
      failure(error)
      if (publish && !closed) {
        const disk = await props
          .request<Pick<EditSource, "revision">>("source", {
            file: current.file,
          })
          .catch(() => undefined)
        if (disk && !closed && disk.revision !== current.revision) {
          publish(undefined, "conflict")
          setStatus("")
        }
      }
      setBusy(false)
    }
  }

  const shortcuts = new AbortController()
  window.addEventListener(
    "docs:before-layout-write",
    (event) => {
      const transferring =
        latestEditor && event instanceof CustomEvent && event.detail === latestEditor
      if ((isDirty() && !transferring) || busy() || surface?.composing) event.preventDefault()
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
        if (!props.studio) props.close()
        return
      }
      event.preventDefault()
      setStatus(
        text(
          "Save or discard your changes before leaving this page.",
          "离开页面前请先保存或放弃修改。",
        ),
      )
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
        event.key.toLowerCase() !== "s"
      )
        return
      if (event.target instanceof Element) {
        // Key presses in a modal or the Studio panel never save the page behind it.
        if (props.studio && event.target.closest('.docs-studio, [role="alertdialog"]')) {
          event.preventDefault()
          return
        }
        if (
          event.target.closest("input, textarea, select") &&
          !event.target.closest("[data-docs-editor-media-fields]")
        )
          return
      }
      event.preventDefault()
      void save()
    },
    { signal: shortcuts.signal },
  )
  onCleanup(() => shortcuts.abort())

  return (
    <section aria-label={text("Edit page", "编辑页面")} class="docs-dev-page-editor">
      <Show when={status()}>
        <p role="status" class="docs-dev-page-edit-notice">
          {status()}
        </p>
      </Show>
      <Show when={source() && !editable()}>
        <p class="docs-dev-page-edit-notice">
          {text("This page has no editable text.", "此页面没有可直接编辑的正文。")}{" "}
          <Show
            when={!props.studio}
            fallback={text("Open Studio for source options.", "可在 Studio 中查看源码选项。")}
          >
            <a href="/__docs/workbench">Open Workbench</a>
          </Show>
        </p>
      </Show>
      <Show when={editable() && source()?.emptyBody && !isDirty() && !status()}>
        <p class="docs-dev-page-edit-notice">
          {text("Press Enter after the title to start writing.", "在标题后按回车开始写作。")}
        </p>
      </Show>
      <div class="docs-dev-page-edit-actions">
        <Tooltip type="description" closeDelay={120}>
          <Button
            render={(trigger) => <TooltipTrigger {...trigger} />}
            class="docs-dev-mode"
            data-active=""
            data-docs-finish-edit=""
            aria-label={
              isDirty() && !props.studio ? "Discard" : text("Exit Edit mode", "退出编辑模式")
            }
            aria-haspopup={props.studio && isDirty() ? "dialog" : undefined}
            disabled={busy() && !confirmExit()}
            onClick={() => {
              if (props.studio && isDirty()) setConfirmExit(true)
              else props.finish(isDirty() ? "discard" : "exit")
            }}
          >
            <span class="docs-dev-mode-indicator" aria-hidden="true" />
            <span class="docs-dev-mode-label">
              {isDirty() && !props.studio ? "Discard" : text("Edit", "编辑")}
            </span>
          </Button>
          <TooltipContent sideOffset={8}>
            {isDirty() && !props.studio
              ? "Discard changes and exit Edit mode"
              : text("Exit Edit mode", "退出编辑模式")}
          </TooltipContent>
        </Tooltip>
        <Show when={typewriter() !== undefined}>
          <Tooltip type="description" closeDelay={120}>
            <Button
              render={(trigger) => <TooltipTrigger {...trigger} />}
              aria-label={text("Typewriter mode", "打字机模式")}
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
              {text(
                "Typewriter mode · Keep the current line centered",
                "打字机模式 · 当前行保持居中",
              )}
            </TooltipContent>
          </Tooltip>
        </Show>
        <Show when={editable()}>
          <Tooltip type="description" closeDelay={120}>
            <Button
              render={(trigger) => <TooltipTrigger {...trigger} />}
              aria-label={text("CJK typography", "中日韩排版")}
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
              {text(
                "CJK typography · Full-width punctuation and spacing between scripts",
                "中日韩排版 · 全角标点与中西文间距",
              )}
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
            aria-label={text("Format selection", "设置所选文字格式")}
          >
            <FormatBar
              text={text}
              floating
              state={formats()}
              busy={busy()}
              toggle={(kind) => surface?.toggleFormat(kind)}
            />
          </div>
          <Show when={source()?.tables?.length}>
            <TableBar
              text={text}
              article={props.article}
              busy={busy()}
              edit={(cell, action) => surface?.editTable(cell, action)}
            />
          </Show>
          <FormatBar
            text={text}
            state={formats()}
            busy={busy()}
            toggle={(kind) => surface?.toggleFormat(kind)}
          />
        </Show>
        <Show when={readOnly()}>
          <span
            class="docs-dev-readonly"
            role="status"
            title={readOnly()}
            aria-description={readOnly()}
          >
            {text("Page is read-only", "此页只读")}
          </span>
        </Show>
        <Tooltip type="description" closeDelay={120} shortcut="mod+s">
          <Button
            render={(trigger) => <TooltipTrigger {...trigger} />}
            aria-label={text("Save page", "保存页面")}
            data-variant="solid"
            disabled={busy() || !isDirty()}
            onClick={() => void save()}
          >
            {text("Save", "保存")}
          </Button>
          <TooltipContent sideOffset={8}>
            {text("Save page", "保存页面")} <TooltipShortcut />
          </TooltipContent>
        </Tooltip>
      </div>
      <Show when={props.studio}>
        <AlertDialog open={confirmExit()} onOpenChange={setConfirmExit}>
          <AlertDialogBackdrop class="docs-studio-backdrop" />
          <AlertDialogContent class="docs-studio docs-studio-confirm">
            <AlertDialogTitle>
              {text("Discard changes and exit?", "放弃修改并退出编辑？")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {text(
                "Keep a draft in this browser to continue later, or discard your edits.",
                "可以把草稿保留在这个浏览器中，稍后继续编辑。",
              )}
            </AlertDialogDescription>
            <div class="docs-studio-actions">
              <AlertDialogClose>{text("Keep editing", "继续编辑")}</AlertDialogClose>
              <Show when={publish}>
                <AlertDialogClose
                  onClick={() => {
                    if (publish?.(undefined, "keep")) props.finish("discard")
                    else
                      setStatus(
                        text(
                          "Couldn't keep a draft. Your edits are still here.",
                          "草稿未能保留，修改仍在本页。",
                        ),
                      )
                  }}
                >
                  {text("Keep draft", "保留草稿")}
                </AlertDialogClose>
              </Show>
              <AlertDialogClose
                value="confirm"
                data-variant="danger"
                data-agent-confirm={text("Discard unsaved edits", "放弃未保存的修改")}
                onClick={() => {
                  publish?.(undefined, "clear")
                  props.finish("discard")
                }}
              >
                {text("Discard changes", "放弃修改")}
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </Show>
      <Show when={source()}>
        <SidebarEditor
          text={text}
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
