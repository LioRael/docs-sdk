import { createEffect, createSignal, Show } from "solid-js"
import { copyFeedback } from "@docs-sdk-dev/web/copy"
import type { SharePageProps } from "@docs-sdk-dev/web/internal/share-page"
import { CopyButton } from "./copy.js"

export function SharePageButton(props: SharePageProps) {
  // The popup adapter reads browser APIs during module initialization.
  const [parts, setParts] = createSignal<typeof import("@ui-sdk/solid/popover")>()
  createEffect(
    () => true,
    () => {
      void import("@ui-sdk/solid/popover").then((module) => setParts(module))
    },
  )
  return (
    <Show when={parts()} keyed>
      {({ Popover, PopoverTrigger, PopoverContent, PopoverTitle, PopoverClose }) => (
        <Popover>
          <PopoverTrigger class={props.className}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M8 10V1.5m-3 3 3-3 3 3M5 7H3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-2" />
            </svg>
            <span>{props.label}</span>
          </PopoverTrigger>
          <PopoverContent
            class="docs-page-share"
            align="start"
            sideOffset={6}
            collisionPadding={8}
            initialFocus="[data-copy-status]"
          >
            <div>
              <PopoverTitle>{props.label}</PopoverTitle>
              <PopoverClose aria-label={props.close}>×</PopoverClose>
            </div>
            <div>
              <span dir="ltr" title={props.url}>
                {props.url}
              </span>
              <CopyButton
                text={props.url}
                copied={props.copied}
                failed={props.failed}
                render={(button, state) => (
                  <button {...button}>
                    {copyFeedback(state.status, props.copyLink, props.copied, props.failed)}
                  </button>
                )}
              />
            </div>
          </PopoverContent>
        </Popover>
      )}
    </Show>
  )
}
