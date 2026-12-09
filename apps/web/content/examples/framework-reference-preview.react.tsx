/** @jsxImportSource react */
"use client"

import { useEffect, useRef, useState } from "react"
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
import "./_shared/demo.css"
import "./framework-reference-preview.css"

export default function ReferencePreviewExample({ docsContext }: PreviewContextProps = {}) {
  const [excerpt, setExcerpt] = useState("Open the preview to read a section excerpt.")
  const pending = useRef<AbortController>(null)
  useEffect(() => () => pending.current?.abort(), [])
  async function load(open: boolean) {
    pending.current?.abort()
    pending.current = null
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    pending.current = controller
    setExcerpt("Loading excerpt…")
    try {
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
    <div className="framework-demo">
      <ReferencePreview.Root onOpenChange={load}>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content className="framework-overlay">
          <p>{excerpt}</p>
          <ReferencePreview.Close>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
    </div>
  )
}
