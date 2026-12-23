import { createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { Choice, Icon, type Settings } from "./studio-controls.tsx"
import type { Page } from "./workbench-editor.tsx"

const devices = new Map([
  ["Fit", 0],
  ["Desktop", 1280],
  ["Tablet", 820],
  ["Phone", 390],
])

export function Preview(props: {
  pages: Page[]
  settings: Settings
  selected?: Page
  guard(check?: () => boolean): void
  select(page: Page): void
}) {
  const home = untrack(() => props.settings.basePath + "/")
  const initial = untrack(() => props.selected?.route ?? props.pages[0]?.route ?? home)
  const [route, setRoute] = createSignal(initial)
  const [address, setAddress] = createSignal(initial)
  const [device, setDevice] = createSignal("Fit")
  const [available, setAvailable] = createSignal(0)
  const [message, setMessage] = createSignal("")
  const [ready, setReady] = createSignal(false)
  const target = () => devices.get(device()) || available()
  const scale = () => (target() ? Math.min(1, available() / target()) : 1)
  let frame!: HTMLIFrameElement
  let observer: ResizeObserver | undefined

  function canLeave() {
    return (
      frame.contentWindow?.dispatchEvent(
        new Event("docs:before-layout-write", { cancelable: true }),
      ) ?? true
    )
  }
  untrack(() => props.guard(canLeave))
  onCleanup(() => {
    observer?.disconnect()
    props.guard()
  })
  function navigate(next: string) {
    if (!canLeave()) {
      setMessage("Save or discard the open draft first.")
      return
    }
    setReady(false)
    setMessage("")
    setAddress(next)
    if (route() === next) frame.src = next
    else setRoute(next)
  }
  function tool(name: string) {
    const opened = frame.contentWindow?.dispatchEvent(
      new CustomEvent("docs:studio-tool", { detail: name, cancelable: true }),
    )
    setMessage(opened ? "" : "Finish the current edit or close the active tool first.")
  }
  function loaded() {
    const route = frame.contentWindow?.location.pathname
    if (!route) return
    setAddress(route)
    const page = props.pages.find((page) => page.route === route)
    if (page) props.select(page)
    setReady(!!frame.contentDocument?.querySelector("#docs-dev-toolbar"))
  }
  const choices = () => [
    ...(props.pages.some((page) => page.route === home) ? [] : [{ label: "Home", value: home }]),
    ...props.pages.map((page) => ({ value: page.route, label: page.title + " · " + page.route })),
  ]
  return (
    <section class="preview">
      <div class="row">
        <div class="page-choice">
          <Choice
            label="Preview page"
            hiddenLabel
            items={choices()}
            value={address()}
            change={navigate}
          />
        </div>
        <SegmentedControl
          aria-label="Preview width"
          value={device()}
          onValueChange={(v) => {
            if (v) setDevice(v)
          }}
        >
          <SegmentedControlIndicator />
          <For each={[...devices.keys()]}>
            {(name) => <SegmentedControlItem value={name}>{name}</SegmentedControlItem>}
          </For>
        </SegmentedControl>
        <a class="text-link" href={address()} target="_blank" rel="noreferrer">
          Full size <Icon name="launch" />
        </a>
      </div>
      <div class="row">
        <div class="actions">
          <Button disabled={!ready()} onClick={() => tool("theme")}>
            Theme
          </Button>
          <Button disabled={!ready()} onClick={() => tool("configuration")}>
            Layout
          </Button>
          <Button disabled={!ready()} onClick={() => tool("source")}>
            Config source
          </Button>
          <Show when={props.settings.editor}>
            <Button data-variant="solid" disabled={!ready()} onClick={() => tool("edit")}>
              Edit page
            </Button>
          </Show>
        </div>
        <small>
          {Math.round(target())} px · {Math.round(scale() * 100)}%
        </small>
      </div>
      <Show when={message()}>
        <p role="alert">{message()}</p>
      </Show>
      <div
        class="stage"
        ref={(node) => {
          observer = new ResizeObserver((entries) => setAvailable(entries[0]!.contentRect.width))
          observer.observe(node)
        }}
      >
        <iframe
          title="Site preview"
          ref={(node) => {
            frame = node
          }}
          src={route()}
          onLoad={loaded}
          style={{
            width: target() + "px",
            height: 100 / (scale() || 1) + "%",
            transform: "scale(" + scale() + ")",
          }}
        />
      </div>
      <small>
        {props.settings.editor
          ? "Edit page also opens controls for the header, sidebar and footer."
          : "Install @docs-sdk-dev/editor to edit content and navigation in the preview."}
      </small>
    </section>
  )
}
