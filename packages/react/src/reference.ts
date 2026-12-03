"use client"

import { createElement, useEffect, useState } from "react"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"

export function ReferencePreview({
  title,
  href,
  endpoint,
}: {
  title: string
  href: string
  endpoint: string
}) {
  const [open, setOpen] = useState(false)
  const [response, setResponse] = useState<{ endpoint: string; markdown?: string }>()
  const ready = response?.endpoint === endpoint ? response : undefined
  useEffect(() => {
    if (!open || ready) return
    const lifetime = new AbortController()
    void fetch(endpoint, { signal: lifetime.signal, credentials: "same-origin" })
      .then(async (result) => {
        if (!result.ok) throw new Error("Reference unavailable")
        const value: { markdown?: unknown } = await result.json()
        if (typeof value.markdown !== "string") throw new Error("Reference unavailable")
        if (!lifetime.signal.aborted) setResponse({ endpoint, markdown: value.markdown })
      })
      .catch(() => {
        if (!lifetime.signal.aborted) setResponse({ endpoint })
      })
    return () => lifetime.abort()
  }, [endpoint, open, ready])
  return createElement(
    Collapsible,
    {
      open,
      onOpenChange: (next) => {
        if (!next && ready?.markdown === undefined) setResponse(undefined)
        setOpen(next)
      },
    },
    createElement("a", { href }, title),
    createElement(CollapsibleTrigger, null, "Preview " + title),
    createElement(
      CollapsiblePanel,
      { "aria-busy": open && !ready },
      ready?.markdown !== undefined
        ? createElement("pre", null, ready.markdown)
        : createElement(
            "p",
            { role: "status" },
            ready ? "Reference unavailable." : "Loading reference…",
          ),
    ),
  )
}
