/** @jsxImportSource react */
"use client"

import { useEffect, useMemo, useState } from "react"
import { DocsProvider } from "@docs-sdk-dev/react/client"
import { Document } from "@docs-sdk-dev/react/document/client"
import { exampleContext, openRuntime, type PreviewContextProps } from "./_shared/publication"
import "./_shared/demo.css"

export default function DocumentExample({ docsContext }: PreviewContextProps = {}) {
  const [runtime, setRuntime] = useState<Awaited<ReturnType<typeof openRuntime>>>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void openRuntime(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setRuntime(value)
      },
      () => {
        if (!controller.signal.aborted) setError(true)
      },
    )
    return () => controller.abort()
  }, [])
  const identity = useMemo(
    () => ({
      scope: "framework",
      id: "content-primitives",
      dimensions: exampleContext(docsContext),
    }),
    [docsContext],
  )
  return (
    <div className="framework-demo">
      {runtime ? (
        <DocsProvider runtime={runtime}>
          <Document.Root identity={identity} anchorPrefix="framework-demo">
            <Document.Title level={3} />
            <Document.Description />
            <Document.Content
              section="body"
              loading={<p>Reading the published guide…</p>}
              render={(markdown) => (
                <p>{markdown.split("\n\n").find((part) => part.trim() && !part.startsWith("#"))}</p>
              )}
            />
            <Document.Outline />
          </Document.Root>
        </DocsProvider>
      ) : (
        <p role="status">{error ? "Publication unavailable." : "Loading publication…"}</p>
      )}
    </div>
  )
}
