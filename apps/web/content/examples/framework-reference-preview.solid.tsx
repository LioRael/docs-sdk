import { createSignal, onCleanup } from "solid-js"
import { Reference, createReferenceBehavior } from "@docs-sdk-dev/solid/content"
import { ReferencePreview } from "@docs-sdk-dev/solid/content/interactive"
import {
  exampleContext,
  exampleDimensions,
  openRuntime,
  type PreviewContextProps,
} from "./_shared/publication"
import "./_shared/demo.css"
import "./framework-reference-preview.css"

export default function ReferencePreviewExample({ docsContext }: PreviewContextProps = {}) {
  const [excerpt, setExcerpt] = createSignal("Open the preview to read a section excerpt.")
  let pending: AbortController | undefined
  onCleanup(() => pending?.abort())
  async function load(open: boolean) {
    pending?.abort()
    pending = undefined
    if (!open) return
    const controller = new AbortController()
    pending = controller
    const { signal } = controller
    setExcerpt("Loading excerpt…")
    try {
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
      if (signal.aborted) return
      setExcerpt(
        typeof markdown === "string"
          ? (markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#")) ??
              "No excerpt")
          : "No excerpt",
      )
    } catch {
      if (!signal.aborted) setExcerpt("Excerpt unavailable.")
    }
  }
  return (
    <div class="framework-demo">
      <ReferencePreview.Root onOpenChange={load}>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content class="framework-overlay">
          <p>{excerpt()}</p>
          <ReferencePreview.Close>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
    </div>
  )
}
