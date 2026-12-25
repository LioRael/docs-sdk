import { createEffect, createSignal, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { request } from "./workbench-request.ts"
import { previewShell, mountPreviewFrame, type DraftPage } from "./studio-frame.ts"
import { text, Icon } from "./studio-elements.tsx"

export type PreviewInput = {
  dirty: boolean
  file: string
  expected: string
  read(): string | undefined
}

export function DraftFrame(props: {
  open: boolean
  route: string
  input?: PreviewInput
  saved: boolean
  width: number
  height: number
  scale: number
  close(): void
}) {
  const [frame, setFrame] = createSignal<ReturnType<typeof mountPreviewFrame>>()
  const [styled, setStyled] = createSignal(false)
  const [draft, setDraft] = createSignal<DraftPage>()
  const [layoutError, setLayoutError] = createSignal("")
  const [draftError, setDraftError] = createSignal("")
  const [waiting, setWaiting] = createSignal(false)
  const [layoutRetry, setLayoutRetry] = createSignal(0)
  const [draftRetry, setDraftRetry] = createSignal(0)
  function retry() {
    // The layout and draft load independently. Retain a successful result
    // or an in-flight render while retrying the part that failed.
    if (layoutError()) setLayoutRetry((v) => v + 1)
    if (draftError()) setDraftRetry((v) => v + 1)
  }
  let element!: HTMLIFrameElement
  const failure = (e: unknown) => (e instanceof Error ? e.message : String(e))
  createEffect(
    () => ({ active: props.open, retry: layoutRetry() }),
    ({ active }) => {
      if (!active) {
        frame()?.dispose()
        setFrame(undefined)
        setStyled(false)
        return
      }
      if (untrack(frame)) return
      const controller = new AbortController()
      setLayoutError("")
      void previewShell(props.route, controller.signal)
        .then((shell) => {
          if (controller.signal.aborted) return
          const mounted = mountPreviewFrame(element, shell, props.close)
          if (!mounted)
            throw new Error(text("Unable to load the page layout.", "无法加载页面布局。"))
          setFrame(mounted)
          // Avoid flashing a full page of unstyled text on first open.
          void mounted.ready.then((loaded) => {
            if (frame() !== mounted || !props.open) return
            if (loaded) setStyled(true)
            else {
              mounted.dispose()
              setFrame(undefined)
              setLayoutError(text("Unable to load the page styles.", "无法加载页面样式。"))
            }
          })
        })
        .catch((e) => {
          if (!controller.signal.aborted) setLayoutError(failure(e))
        })
      return () => controller.abort()
    },
  )
  onCleanup(() => frame()?.dispose())
  createEffect(
    () => ({ input: props.input, retry: draftRetry() }),
    ({ input }, previous) => {
      if (!input?.dirty) {
        setWaiting(false)
        setDraft(undefined)
        setDraftError("")
        return
      }
      const controller = new AbortController()
      const { signal } = controller
      // Keep a valid draft visible during quick edits. Announce an update
      // only if it actually takes time, not for every typed character.
      const slow = window.setTimeout(() => setWaiting(true), 480)
      const update = async () => {
        try {
          const candidate = input.read()
          if (candidate === undefined) return
          const result = await request<DraftPage>(
            "draft-preview",
            {
              route: new URL(props.route, location.href).pathname,
              file: input.file,
              expected: input.expected,
              candidate,
            },
            signal,
          )
          if (!signal.aborted) {
            setDraft(result)
            setDraftError("")
          }
        } catch (e) {
          if (!signal.aborted) setDraftError(failure(e))
        } finally {
          clearTimeout(slow)
          if (!signal.aborted) setWaiting(false)
        }
      }
      // A paste or IME commit can emit several changes. Serialize once after
      // the burst, and ignore any response that raced a later keystroke.
      const timer = window.setTimeout(update, previous?.input?.dirty ? 160 : 0)
      return () => {
        clearTimeout(timer)
        clearTimeout(slow)
        controller.abort()
      }
    },
  )
  createEffect(
    () => ({ view: frame(), page: props.saved ? undefined : draft() }),
    ({ view, page }) => view?.show(page),
  )
  // An incomplete first edit has no valid draft yet. Show the saved shell
  // behind the diagnostic until the author finishes typing.
  const problem = () => layoutError() || (styled() && !props.saved && draftError())
  const ready = () => styled() && (props.saved || !props.input?.dirty || draft() || draftError())
  return (
    <>
      <iframe
        title={text("Site preview", "站点预览")}
        sandbox="allow-same-origin"
        ref={(node) => {
          element = node
        }}
        style={{
          width: props.width + "px",
          height: props.height + "px",
          transform: "scale(" + props.scale + ")",
          visibility: ready() ? "visible" : "hidden",
        }}
      />
      <Show
        when={problem()}
        fallback={
          <Show when={props.open && (!ready() || (waiting() && !props.saved))}>
            <span class="docs-preview-state" role="status">
              {text("Updating preview…", "正在更新预览…")}
            </span>
          </Show>
        }
      >
        <div class="docs-preview-state" role="alert">
          <strong>
            {layoutError()
              ? text("Preview unavailable", "暂时无法预览")
              : draft()
                ? text("Showing the last valid draft", "当前显示上次有效的草稿")
                : text("Showing the saved page", "当前显示已保存的页面")}
          </strong>
          <span>{problem()}</span>
          <Button onClick={retry}>
            <Icon name="refresh" />
            {text("Retry", "重试")}
          </Button>
        </div>
      </Show>
      <Show when={draft()?.reduced && !props.saved && !problem() && !waiting()}>
        <span class="docs-preview-state" role="status">
          {text("Some components are shown as static content.", "部分组件以静态内容显示。")}
        </span>
      </Show>
    </>
  )
}
