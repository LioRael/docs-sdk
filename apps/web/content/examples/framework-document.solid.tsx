import { createEffect, createSignal, onCleanup, Show } from "solid-js"
import { DocsProvider, type DocsRuntime } from "@docs-sdk-dev/solid"
import { Document } from "@docs-sdk-dev/solid/document"
import { exampleContext, openRuntime, type PreviewContextProps } from "./_shared/publication"
import "./_shared/demo.css"

export default function DocumentExample({ docsContext }: PreviewContextProps = {}) {
  const [runtime, setRuntime] = createSignal<DocsRuntime>()
  const [error, setError] = createSignal(false)
  const lifetime = new AbortController()
  onCleanup(() => lifetime.abort())
  createEffect(
    () => undefined,
    () => {
      void openRuntime(lifetime.signal).then(
        (value) => {
          if (!lifetime.signal.aborted) setRuntime(value)
        },
        () => {
          if (!lifetime.signal.aborted) setError(true)
        },
      )
    },
  )
  return (
    <div class="framework-demo">
      <Show
        when={runtime()}
        fallback={
          <p role="status">{error() ? "Publication unavailable." : "Loading publication…"}</p>
        }
      >
        {(value) => (
          <DocsProvider runtime={value()}>
            <Document.Root
              identity={{
                scope: "framework",
                id: "content-primitives",
                dimensions: exampleContext(docsContext),
              }}
              anchorPrefix="framework-demo"
            >
              <Document.Title level={3} />
              <Document.Description />
              <Document.Content
                section="body"
                loading={<p>Reading the published guide…</p>}
                render={(markdown) => (
                  <p>
                    {markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#"))}
                  </p>
                )}
              />
              <Document.Outline />
            </Document.Root>
          </DocsProvider>
        )}
      </Show>
    </div>
  )
}
