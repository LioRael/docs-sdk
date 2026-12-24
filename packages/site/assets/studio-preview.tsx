import { createSignal, For, onCleanup, Show } from "solid-js"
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
import { text, Icon, ActionLabel } from "./studio-elements.tsx"

const devices = new Map([
  ["Fit", { width: 0, height: 0, zh: "适应" }],
  ["Desktop", { width: 1280, height: 800, zh: "桌面" }],
  ["Tablet", { width: 820, height: 1080, zh: "平板" }],
  ["Phone", { width: 390, height: 844, zh: "手机" }],
])

// Only the opt-in size check needs a second viewport. Editing always happens in the site.
export function Preview(props: { route: string }) {
  const [device, setDevice] = createSignal("Fit")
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
    <Dialog onOpenChange={() => setActual(false)}>
      <DialogTrigger>
        <Icon name="preview" />
        <ActionLabel full={text("Preview sizes", "尺寸预览")} short={text("Preview", "预览")} />
      </DialogTrigger>
      <DialogBackdrop class="docs-studio-backdrop" />
      <DialogContent class="docs-studio docs-studio-preview">
        <div class="docs-studio-viewport">
          <div>
            <DialogTitle>{text("Saved page", "已保存的页面")}</DialogTitle>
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
            <a
              href={props.route}
              target="_blank"
              rel="noreferrer"
              aria-label={text("Open saved page in a new tab", "在新标签页打开已保存的页面")}
              title={text("Open in new tab", "在新标签页打开")}
            >
              <Icon name="launch" />
            </a>
            <DialogClose>{text("Done", "完成")}</DialogClose>
          </div>
        </div>
        <div
          class="docs-studio-stage"
          ref={(node) => {
            stage = node
            const observer = new ResizeObserver((entries) => {
              const { width, height } = entries[0]!.contentRect
              setAvailable({ width: Math.floor(width), height: Math.floor(height) })
            })
            observer.observe(node)
            onCleanup(() => observer.disconnect())
          }}
        >
          <div
            class="docs-studio-screen"
            style={{ width: width() * scale() + "px", height: height() * scale() + "px" }}
          >
            <iframe
              title={text("Site preview", "站点预览")}
              src={props.route}
              style={{
                width: width() + "px",
                height: height() + "px",
                transform: "scale(" + scale() + ")",
              }}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
