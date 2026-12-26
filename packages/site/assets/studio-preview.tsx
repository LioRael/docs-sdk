import {
  createEffect,
  createMemo,
  createSignal,
  flush,
  For,
  onCleanup,
  Show,
  untrack,
} from "solid-js"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { Button } from "@ui-sdk/solid/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/solid/tooltip"
import { text, Icon, ActionLabel } from "./studio-elements.tsx"
import { inlineDraft } from "./studio-draft.ts"
import { DraftFrame, type PreviewInput } from "./studio-draft-frame.tsx"

const devices = new Map([
  ["Fit", { width: 0, height: 0, zh: "适应" }],
  ["Desktop", { width: 1280, height: 800, zh: "桌面" }],
  ["Tablet", { width: 820, height: 1080, zh: "平板" }],
  ["Phone", { width: 390, height: 844, zh: "手机" }],
])

const [beside, setBeside] = createSignal<string>()
const wide = "(min-width: 1024px) and (min-height: 480px)"

// Moving the preview changes how every preceding paragraph wraps. Keep the
// same point within the visible passage, including when the outline moves
// to the top. Observe only the editor's scrollport while the preview is open.
function preservePassage() {
  const main = document.getElementById("main")
  if (!main) return
  let box = main.getBoundingClientRect()
  let block: Element | undefined
  let fraction = 0
  function remember() {
    const current = main!.getBoundingClientRect()
    if (current.width !== box.width || current.height !== box.height) return
    block = undefined
    if (main!.scrollTop <= 0) return
    const center = current.top + current.height / 2
    const anchor = document
      .elementsFromPoint(current.left + current.width / 2, center)
      .find((element) => main!.contains(element))
      ?.closest(".prose > *, .article-lead, h1")
    if (!anchor || !main!.contains(anchor)) return
    const rect = anchor.getBoundingClientRect()
    if (rect.height) {
      block = anchor
      fraction = (center - rect.top) / rect.height
    }
  }
  function restore() {
    if (!main!.isConnected) return
    const current = main!.getBoundingClientRect()
    if (current.width === box.width && current.height === box.height) return
    box = current
    if (!block || !main!.contains(block)) return
    const rect = block.getBoundingClientRect()
    const top = rect.top + rect.height * fraction - (current.top + current.height / 2)
    if (Math.abs(top) > 1) main!.scrollBy({ top, behavior: "instant" })
  }
  remember()
  const observer = new ResizeObserver(restore)
  observer.observe(main)
  main.addEventListener("scroll", remember, { passive: true })
  return () => {
    observer.disconnect()
    main.removeEventListener("scroll", remember)
    requestAnimationFrame(restore)
  }
}

export function DockPreview(props: { active: boolean }) {
  return <Preview route={location.pathname + location.search} dock active={props.active} />
}

export function Preview(props: {
  route: string
  dock?: boolean
  active?: boolean
  dismissPanel?(): void
  source?(): PreviewInput | undefined
}) {
  const [open, setOpen] = createSignal(false)
  const [resident, setResident] = createSignal(untrack(() => !!props.source))
  const [side, setSide] = createSignal(false)
  const [device, setDevice] = createSignal("Fit")
  const [saved, setSaved] = createSignal(false)
  const [canSplit, setCanSplit] = createSignal(false)
  const [route, setRoute] = createSignal("")
  const input = createMemo(() => {
    if (!open()) return
    if (props.source) return props.source()
    const current = inlineDraft()
    if (current)
      return {
        dirty: current.dirty,
        file: current.editor.file,
        expected: current.editor.revision,
        read: current.editor.read,
      }
  })
  const dirty = () => !!input()?.dirty
  const split = () => open() && canSplit() && side()
  const icon = () => !!props.source || props.dock
  const triggerLabel = () =>
    props.dock ? text("Live preview", "实时预览") : text("Preview sizes", "尺寸预览")
  const compareLabel = () =>
    showDraft() ? text("Show saved page", "查看已保存页面") : text("Show draft", "查看草稿")
  const layoutLabel = () =>
    split() ? text("Expand preview", "放大预览") : text("Preview beside editor", "并排预览")
  let releasePassage: (() => void) | undefined
  onCleanup(() => releasePassage?.())
  function changeOpen(next: boolean, initial?: string) {
    if (next) {
      if (props.dismissPanel && inlineDraft()?.dirty) {
        props.dismissPanel()
        setBeside("Phone")
        return
      }
      if (props.dock) {
        setResident(true)
        if (!open()) releasePassage = preservePassage()
      }
      const matches = matchMedia(wide).matches
      setCanSplit(matches)
      setSide(!!props.dock && matches)
      setDevice(initial ?? (props.dock ? "Phone" : "Fit"))
      setSaved(false)
      setActual(false)
      setRoute(props.dock ? location.pathname + location.search : props.route)
    } else {
      releasePassage?.()
      releasePassage = undefined
    }
    setOpen(next)
  }
  function toggleSplit() {
    if (props.dismissPanel) {
      changeOpen(false)
      props.dismissPanel()
      setBeside(device())
    } else {
      setSide(!side())
      setActual(false)
      resetScroll()
    }
  }
  if (untrack(() => props.dock)) {
    // Adding, removing or navigating a subframe invalidates native undo in
    // WebKit. Prepare one empty sandbox before the first edit. It owns no
    // site content, listeners or requests while the preview is closed.
    function prepare(event: Event) {
      if (
        !resident() &&
        props.active &&
        event.target instanceof Element &&
        event.target.closest("#main[contenteditable=true]")
      ) {
        setResident(true)
        flush()
      }
    }
    document.addEventListener("focusin", prepare, true)
    document.addEventListener("beforeinput", prepare, true)
    onCleanup(() => {
      document.removeEventListener("focusin", prepare, true)
      document.removeEventListener("beforeinput", prepare, true)
    })
    createEffect(
      () => ({ active: props.active, dirty: inlineDraft()?.dirty }),
      ({ active, dirty }) => {
        if (!active) {
          changeOpen(false)
          if (!dirty) setResident(false)
        }
        if (dirty === undefined) setResident(false)
      },
    )
    createEffect(beside, (next) => {
      if (next) {
        changeOpen(true, next)
        setBeside(undefined)
      }
    })
  }
  createEffect(open, (visible) => {
    if (!visible) return
    const media = matchMedia(wide)
    const resize = () => setCanSplit(media.matches)
    const close = () => changeOpen(false)
    // The non-modal dialog handles Escape while it has focus. Let an author
    // also dismiss the adjacent viewport without leaving their insertion point.
    function escape(event: KeyboardEvent) {
      if (
        !split() ||
        event.key !== "Escape" ||
        event.isComposing ||
        event.defaultPrevented ||
        !(event.target instanceof HTMLElement) ||
        !event.target.closest("#main, .docs-studio-source") ||
        document.querySelector(
          '[role="menu"][data-open], [role="alertdialog"], [role="listbox"][data-open]',
        )
      )
        return
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    media.addEventListener("change", resize)
    window.addEventListener("docs:before-page-commit", close)
    window.addEventListener("keydown", escape, true)
    return () => {
      media.removeEventListener("change", resize)
      window.removeEventListener("docs:before-page-commit", close)
      window.removeEventListener("keydown", escape, true)
    }
  })
  createEffect(dirty, (changed) => {
    if (!changed) setSaved(false)
  })
  const showDraft = () => dirty() && !saved()
  const [available, setAvailable] = createSignal({ width: 0, height: 0 })
  const [actual, setActual] = createSignal(false)
  const width = () => devices.get(device())?.width || available().width
  const height = () => devices.get(device())?.height || available().height
  const fit = () =>
    width() && height()
      ? Math.min(1, available().width / width(), available().height / height())
      : 1
  const scale = () => (actual() ? 1 : fit())
  let stage: HTMLDivElement | undefined
  function resetScroll() {
    stage?.scrollTo({ top: 0, left: 0 })
  }
  return (
    <Dialog
      open={open()}
      onOpenChange={(next) => changeOpen(next)}
      modal={!split()}
      closeOnOutsidePress={!split()}
    >
      <Tooltip type="description" closeDelay={120} disabled={!icon() || open()}>
        <DialogTrigger
          render={(trigger) => <TooltipTrigger {...trigger} />}
          class={icon() ? "docs-studio-icon docs-studio-preview-trigger" : undefined}
          aria-label={triggerLabel()}
        >
          <Icon name="preview" />
          <Show when={!icon()}>
            <ActionLabel full={triggerLabel()} short={text("Preview", "预览")} />
          </Show>
        </DialogTrigger>
        <TooltipContent sideOffset={8}>{triggerLabel()}</TooltipContent>
      </Tooltip>
      <Show when={!split()}>
        <DialogBackdrop class="docs-studio-backdrop" />
      </Show>
      <DialogContent
        class="docs-studio docs-studio-preview"
        keepMounted={resident()}
        data-split={split() ? (props.source ? "source" : "page") : undefined}
        initialFocus="content"
      >
        <div class="docs-studio-viewport">
          <div>
            <DialogTitle>
              {showDraft() ? text("Draft preview", "草稿预览") : text("Saved page", "已保存的页面")}
            </DialogTitle>
            <small aria-live="polite">
              {Math.round(width())} × {Math.round(height())} · {Math.round(scale() * 100)}%
            </small>
          </div>
          <SegmentedControl
            data-docs-segmented-control=""
            aria-label={text("Preview width", "预览宽度")}
            value={device()}
            onValueChange={(value) => {
              if (value) {
                setDevice(value)
                setActual(false)
                resetScroll()
              }
            }}
          >
            <SegmentedControlIndicator />
            <For each={[...devices]}>
              {([name, device]) => (
                <SegmentedControlItem value={name}>{text(name, device.zh)}</SegmentedControlItem>
              )}
            </For>
          </SegmentedControl>
          <div class="docs-studio-actions">
            <Show when={dirty()}>
              <Tooltip type="description" closeDelay={120}>
                <Button
                  render={(trigger) => <TooltipTrigger {...trigger} />}
                  aria-label={compareLabel()}
                  onClick={() => setSaved(!saved())}
                >
                  <Icon name={showDraft() ? "history" : "page"} />
                </Button>
                <TooltipContent sideOffset={8}>{compareLabel()}</TooltipContent>
              </Tooltip>
            </Show>
            <Show
              when={
                canSplit() && (props.dock || props.source || (props.dismissPanel && inlineDraft()))
              }
            >
              <Tooltip type="description" closeDelay={120}>
                <Button
                  render={(trigger) => <TooltipTrigger {...trigger} />}
                  class="docs-preview-split"
                  onClick={toggleSplit}
                  aria-label={layoutLabel()}
                >
                  <Icon name={split() ? "expand" : "split"} />
                  <Show when={!split()}>{text("Side by side", "并排预览")}</Show>
                </Button>
                <TooltipContent sideOffset={8}>{layoutLabel()}</TooltipContent>
              </Tooltip>
            </Show>
            <Show when={fit() < 1}>
              <Button
                aria-label={
                  actual() ? text("Scale to fit", "缩放至适应窗口") : text("Full size", "原尺寸")
                }
                onClick={() => {
                  setActual(!actual())
                  resetScroll()
                }}
              >
                {actual() ? text("Fit", "适应") : "100%"}
              </Button>
            </Show>
            <Show when={!dirty() && !split()}>
              <a
                href={route()}
                target="_blank"
                rel="noreferrer"
                aria-label={text("Open saved page in a new tab", "在新标签页打开已保存的页面")}
                title={text("Open in new tab", "在新标签页打开")}
              >
                <Icon name="launch" />
              </a>
            </Show>
            <DialogClose aria-label={text("Done", "完成")}>
              <Show when={!split()} fallback={<Icon name="close" />}>
                {text("Done", "完成")}
              </Show>
            </DialogClose>
          </div>
        </div>
        <div
          class="docs-studio-stage"
          ref={(node) => {
            stage = node
            let update = 0
            const observer = new ResizeObserver((entries) => {
              const { width, height } = entries[0]!.contentRect
              cancelAnimationFrame(update)
              update = requestAnimationFrame(() => {
                setAvailable({ width: Math.floor(width), height: Math.floor(height) })
              })
            })
            observer.observe(node)
            onCleanup(() => {
              observer.disconnect()
              cancelAnimationFrame(update)
            })
          }}
        >
          <div
            class="docs-studio-screen"
            style={{ width: width() * scale() + "px", height: height() * scale() + "px" }}
          >
            <Show when={open() || resident()}>
              <Show
                when={input() || resident() || props.dock}
                fallback={
                  <iframe
                    title={text("Site preview", "站点预览")}
                    src={route()}
                    style={{
                      width: width() + "px",
                      height: height() + "px",
                      transform: "scale(" + scale() + ")",
                    }}
                  />
                }
              >
                <DraftFrame
                  open={open()}
                  route={route()}
                  input={input()}
                  saved={!showDraft()}
                  width={width()}
                  height={height()}
                  scale={scale()}
                  close={() => changeOpen(false)}
                />
              </Show>
            </Show>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
