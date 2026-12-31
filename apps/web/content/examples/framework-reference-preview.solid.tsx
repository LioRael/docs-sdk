import { createSignal, onCleanup, Show } from "solid-js"
import { Reference, createReferenceBehavior } from "@docs-sdk-dev/solid/content"
import { ReferencePreview } from "@docs-sdk-dev/solid/content/interactive"
import {
  exampleContext,
  exampleDimensions,
  openRuntime,
  type PreviewContextProps,
} from "./_shared/publication"
import { Button } from "@ui-sdk/solid/button"
import {
  createReferencePreviewLoader,
  type ReferencePreviewState,
} from "@docs-sdk-dev/web/reference"
import "./_shared/demo.css"
import "./framework-reference-preview.css"

export default function ReferencePreviewExample({ docsContext }: PreviewContextProps = {}) {
  const [state, setState] = createSignal<ReferencePreviewState>({ status: "loading" })
  let dismiss: HTMLButtonElement | undefined
  const loader = createReferencePreviewLoader(async (signal) => {
    const runtime = await openRuntime(signal)
    const target = {
      scope: "framework/components/code",
      id: "code-block",
      dimensions: exampleDimensions(),
    }
    const resolved = await createReferenceBehavior(runtime).resolve(
      target,
      exampleContext(docsContext),
    )
    const markdown = resolved.status === "exact" ? await resolved.value.preview() : undefined

    return typeof markdown === "string"
      ? markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#"))
      : undefined
  }, setState)
  onCleanup(loader.close)
  const excerpt = () => {
    const result = state()
    return result.status === "ready"
      ? result.text
      : result.status === "loading"
        ? "Loading excerpt…"
        : result.status === "empty"
          ? "No excerpt"
          : "Excerpt unavailable."
  }
  return (
    <div class="framework-demo">
      <ReferencePreview.Root onOpenChange={(open) => (open ? loader.open() : loader.close())}>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content class="framework-overlay">
          <p role="status">{excerpt()}</p>
          <Show when={state().status === "error"}>
            <Button
              onClick={() => {
                dismiss?.focus({ preventScroll: true })
                return loader.open()
              }}
            >
              Retry
            </Button>{" "}
          </Show>
          <ReferencePreview.Close ref={dismiss}>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
    </div>
  )
}
