import { createSignal, For, onCleanup } from "solid-js"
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
import { Icon } from "./studio-controls.tsx"

const devices = new Map([
  ["Fit", 0],
  ["Desktop", 1280],
  ["Tablet", 820],
  ["Phone", 390],
])

// Only the opt-in size check needs a second viewport. Editing always happens in the site.
export function Preview(props: { route: string }) {
  const [device, setDevice] = createSignal("Fit")
  const [available, setAvailable] = createSignal(0)
  const target = () => devices.get(device()) || available()
  const scale = () => (target() ? Math.min(1, available() / target()) : 1)
  return (
    <Dialog>
      <DialogTrigger>Preview sizes</DialogTrigger>
      <DialogBackdrop />
      <DialogContent class="docs-studio docs-studio-preview">
        <div class="docs-studio-row">
          <DialogTitle>Saved page</DialogTitle>
          <SegmentedControl
            data-docs-segmented-control=""
            aria-label="Preview width"
            value={device()}
            onValueChange={(value) => {
              if (value) setDevice(value)
            }}
          >
            <SegmentedControlIndicator />
            <For each={[...devices.keys()]}>
              {(name) => <SegmentedControlItem value={name}>{name}</SegmentedControlItem>}
            </For>
          </SegmentedControl>
          <small>
            {Math.round(target())} px · {Math.round(scale() * 100)}%
          </small>
          <a href={props.route} target="_blank" rel="noreferrer">
            Full size <Icon name="launch" />
          </a>
          <DialogClose>Done</DialogClose>
        </div>
        <div
          class="docs-studio-stage"
          ref={(node) => {
            const observer = new ResizeObserver((entries) =>
              setAvailable(entries[0]!.contentRect.width),
            )
            observer.observe(node)
            onCleanup(() => observer.disconnect())
          }}
        >
          <iframe
            title="Site preview"
            src={props.route}
            style={{
              width: target() + "px",
              height: 100 / (scale() || 1) + "%",
              transform: "scale(" + scale() + ")",
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
