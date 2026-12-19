import { render } from "@solidjs/web"
import { createSignal, onCleanup, onSettled, Show } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { PreviewWorkspace } from "@docs-sdk-dev/solid/internal/preview-workspace"
import { createPlaygroundBehavior, type PreviewSlots } from "./playground.js"
import {
  createPlaygroundStore,
  mountPlayground,
  type createPlaygroundGroup,
} from "@docs-sdk-dev/web/playground"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import type { ExampleControls, ExamplePreview } from "@docs-sdk-dev/core"

export interface PreviewOptions {
  name: string
  load: import("@docs-sdk-dev/web/island-adapter").IslandLoader
  controls?: ExampleControls
  preview?: Omit<ExamplePreview, "localDimension">
  files?: readonly { file: string; load(signal: AbortSignal): Promise<string> }[]
  slots?: PreviewSlots
  group?: ReturnType<typeof createPlaygroundGroup>
  context?: import("@docs-sdk-dev/core/context").ContextController
  onError?(error: unknown): void
}

/** Mount the Site workspace on a client-owned element. Dispose before changing variants or leaving the page. */
export function mountPreview(host: HTMLElement, options: PreviewOptions) {
  const fallback = Array.from(host.childNodes)
  const surface = host.ownerDocument.createElement("div")
  surface.dataset.docsExampleName = options.name
  const { controls, preview, slots, files = [] } = options
  const store =
    controls && preview?.group && options.group
      ? options.group(preview.group, controls)
      : createPlaygroundStore(() => controls)
  const labels = readClientLabels()
  function Example() {
    let target!: HTMLDivElement
    let active: ReturnType<typeof mountPlayground> | undefined
    const [status, setStatus] = createSignal<"loading" | "ready" | "failed">("loading")
    onSettled(() => {
      active = mountPlayground(target, {
        load: options.load,
        controls,
        store,
        context: options.context,
        theme: preview?.isolated ? undefined : preview?.theme,
        onReady: () => setStatus("ready"),
        onError(error) {
          setStatus("failed")
          options.onError?.(error)
        },
      })
    })
    onCleanup(() => active?.dispose())
    return (
      <div
        class="example-body"
        aria-busy={status() === "loading" ? "true" : "false"}
        data-docs-example-ready={status() === "ready" ? "" : undefined}
      >
        <div ref={target} />
        <Show when={status() === "loading"}>
          <span role="status">{labels.exampleLoading}</span>
        </Show>
        <Show when={status() === "failed"}>
          <Button
            onClick={() => {
              setStatus("loading")
              void active?.retry()
            }}
          >
            {labels.retryExample}
          </Button>
        </Show>
      </div>
    )
  }
  host.replaceChildren(surface)
  try {
    const dispose = render(() => {
      const behavior = createPlaygroundBehavior(() => controls, store)
      const editor = controls && preview?.layout !== "code" ? { controls, ...behavior } : undefined
      return (
        <PreviewWorkspace
          host={surface}
          files={files}
          preview={preview}
          slots={slots}
          editor={editor}
        >
          {preview?.layout !== "code" && <Example />}
        </PreviewWorkspace>
      )
    }, surface)
    return () => {
      dispose()
      if (surface.parentNode === host) host.replaceChildren(...fallback)
    }
  } catch (error) {
    host.replaceChildren(...fallback)
    throw error
  }
}
