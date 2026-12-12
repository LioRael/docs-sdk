import { createSignal, flush, onCleanup, Show, untrack } from "solid-js"
import { spread } from "@solidjs/web"
import type { SelectProps } from "./control-select.ts"

type Controls = typeof import("./control-select.ts")

/** Keep the same focusable button across navigation and the first opening of its popup. */
export function SelectEntry(props: SelectProps) {
  const [controls, setControls] = createSignal<Controls>()
  const trigger = (
    <button
      {...props.triggerData}
      type="button"
      class={props.triggerClass}
      disabled={props.disabled}
      data-slot="select-trigger"
      role="combobox"
      aria-label={props.label}
      aria-haspopup="listbox"
      aria-expanded="false"
    >
      {props.leading}
      <span data-slot="select-value">
        {props.displayValue ?? props.items.find((item) => item.value === props.value)?.label}
      </span>
    </button>
  ) as HTMLButtonElement
  const entry = new AbortController()
  const { signal } = entry
  let loading: Promise<void> | undefined
  const pending: (KeyboardEvent | MouseEvent)[] = []
  function activate() {
    loading ??= import("./control-select.ts")
      .then((module) => {
        if (signal.aborted || !trigger.isConnected) return
        entry.abort()
        setControls(module)
        flush()
        for (const event of pending.splice(0)) trigger.dispatchEvent(event)
      })
      .catch((error: unknown) => {
        loading = undefined
        pending.length = 0
        console.error("Could not load the documentation selector.", error)
      })
  }

  for (const event of ["pointerenter", "focus", "pointerdown"] as const)
    trigger.addEventListener(event, activate, { passive: true, signal })
  trigger.addEventListener(
    "blur",
    () => {
      pending.length = 0
    },
    { signal },
  )
  trigger.addEventListener(
    "click",
    (event) => {
      pending.push(new MouseEvent("click", event))
      activate()
    },
    { signal },
  )
  trigger.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        pending.length = 0
        return
      }
      // A native button emits a click for Enter and Space. Replaying a synthetic
      // keydown cannot reproduce that default action.
      if (event.key === "Enter" || event.key === " ") return
      if (
        event.ctrlKey ||
        event.metaKey ||
        (event.key.length !== 1 && !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
      )
        return
      event.preventDefault()
      pending.push(new KeyboardEvent("keydown", event))
      activate()
    },
    { signal },
  )
  if (untrack(() => props.defaultOpen)) activate()
  onCleanup(() => entry.abort())
  return (
    <>
      {trigger}
      <Show when={controls()} keyed>
        {({ Select }) => (
          <Select
            {...props}
            renderTrigger={(attrs) => {
              // The entry owns its children so the same button and label survive activation.
              spread(trigger, attrs, true)
              return null
            }}
          />
        )}
      </Show>
    </>
  )
}
