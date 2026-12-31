/** @jsxImportSource react */
"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  Reference,
  ReferencePreview,
  createReferenceBehavior,
} from "@docs-sdk-dev/react/content/client"
import {
  exampleContext,
  exampleDimensions,
  openRuntime,
  type PreviewContextProps,
} from "./_shared/publication"
import { Button } from "@ui-sdk/react/button"
import {
  createReferencePreviewLoader,
  type ReferencePreviewState,
} from "@docs-sdk-dev/web/reference"
import "./_shared/demo.css"
import "./framework-reference-preview.css"

export default function ReferencePreviewExample({ docsContext }: PreviewContextProps = {}) {
  const [state, setState] = useState<ReferencePreviewState>({ status: "loading" })
  const dismiss = useRef<HTMLButtonElement>(null)
  const loader = useMemo(
    () =>
      createReferencePreviewLoader(async (signal) => {
        const runtime = await openRuntime(signal)
        const resolved = await createReferenceBehavior(runtime).resolve(
          {
            scope: "framework/components/code",
            id: "code-block",
            dimensions: exampleDimensions(),
          },
          exampleContext(docsContext),
        )
        const markdown = resolved.status === "exact" ? await resolved.value.preview() : undefined

        return typeof markdown === "string"
          ? markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#"))
          : undefined
      }, setState),
    [docsContext],
  )
  useEffect(() => loader.close, [loader])
  const excerpt =
    state.status === "ready"
      ? state.text
      : state.status === "loading"
        ? "Loading excerpt…"
        : state.status === "empty"
          ? "No excerpt"
          : "Excerpt unavailable."
  return (
    <div className="framework-demo">
      <ReferencePreview.Root onOpenChange={(open) => (open ? loader.open() : loader.close())}>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content className="framework-overlay">
          <p role="status">{excerpt}</p>
          {state.status === "error" && (
            <Button
              onClick={() => {
                dismiss.current?.focus({ preventScroll: true })
                return loader.open()
              }}
            >
              Retry
            </Button>
          )}{" "}
          <ReferencePreview.Close ref={dismiss}>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
    </div>
  )
}
