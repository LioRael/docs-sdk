"use client"

import { createElement, useRef, useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"

type PreviewLoader = (endpoint: string, signal: AbortSignal) => Promise<string | undefined>

async function loadReference(endpoint: string, signal: AbortSignal) {
  const result = await fetch(endpoint, { signal, credentials: "same-origin" })
  if (!result.ok) return
  const value = (await result.json()) as { markdown?: unknown }
  return typeof value.markdown === "string" ? value.markdown : undefined
}

export function useReferencePreview(
  endpoint: string,
  open: boolean,
  load: PreviewLoader = loadReference,
) {
  const [response, setResponse] = useState<{
    endpoint: string
    load: PreviewLoader
    markdown?: string
  }>()
  const ready = response?.endpoint === endpoint && response.load === load ? response : undefined
  useEffect(() => {
    if (!open) {
      if (ready && ready.markdown === undefined) setResponse(undefined)
      return
    }
    if (ready) return
    const lifetime = new AbortController()
    const complete = (markdown?: string) => {
      if (!lifetime.signal.aborted) setResponse({ endpoint, load, markdown })
    }
    async function read() {
      try {
        complete(await load(endpoint, lifetime.signal))
      } catch {
        complete()
      }
    }
    void read()
    return () => lifetime.abort()
  }, [endpoint, load, open, ready])
  if (!open) return { status: "idle" } as const
  if (!ready) return { status: "loading" } as const
  if (ready.markdown === undefined)
    return { status: "error", retry: () => setResponse(undefined) } as const
  return { status: "ready", markdown: ready.markdown } as const
}

export function ReferencePreview({
  title,
  href,
  endpoint,
  load,
}: {
  title: string
  href: string
  endpoint: string
  load?: PreviewLoader
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const preview = useReferencePreview(endpoint, open, load)
  return createElement(
    Collapsible,
    { open, onOpenChange: setOpen, ...{ "data-docs-inline-reference": "" } },
    createElement("a", { href }, title),
    createElement(CollapsibleTrigger, { ref: trigger }, "Preview " + title),
    createElement(
      CollapsiblePanel,
      { "aria-busy": preview.status === "loading" },
      preview.status === "ready"
        ? preview.markdown.trim()
          ? createElement("pre", null, preview.markdown)
          : createElement("p", { role: "status" }, "No excerpt.")
        : preview.status === "idle"
          ? null
          : createElement(
              "p",
              { role: "status" },
              preview.status === "error" ? "Reference unavailable." : "Loading reference…",
            ),
      preview.status === "error"
        ? createElement(
            Button,
            {
              onClick: () => {
                trigger.current?.focus({ preventScroll: true })
                preview.retry()
              },
            },
            "Retry",
          )
        : null,
    ),
  )
}
