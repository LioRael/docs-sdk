"use client"

import { useRouter } from "next/navigation.js"
import { createElement, useEffect, useRef, useState, type ReactNode } from "react"

type Failure = { code: string; message: string; source?: string; line?: number }

const panel = {
  position: "fixed",
  inset: "auto 1rem 1rem 1rem",
  zIndex: 2147483647,
  maxHeight: "50vh",
  overflow: "auto",
  padding: "1rem 1.25rem",
  borderRadius: 12,
  background: "#2b0f12",
  color: "#ffe9ea",
  font: "13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace",
  boxShadow: "0 12px 40px #0006",
} as const

/**
 * Follow `devNext` builds from an open page. A build that changes the publication refreshes the route in place,
 * which keeps client state and scroll. A failed build shows its error until the next one succeeds.
 */
export function DevRefresh({ url, revision }: { url: string; revision: string }): ReactNode {
  const router = useRouter()
  const served = useRef(revision)
  const [failure, setFailure] = useState<Failure>()
  useEffect(() => {
    const events = new EventSource(url)
    events.addEventListener("message", (event) => {
      const message = JSON.parse(event.data as string) as
        ({ type: "failed" } & Failure) | { type: "built"; revision: string } | { type?: undefined }
      if (message.type === "failed") return setFailure(message)
      if (message.type !== "built") return
      setFailure(undefined)
      if (message.revision === served.current) return
      served.current = message.revision
      router.refresh()
    })
    return () => events.close()
  }, [url, router])
  if (!failure) return null
  const where = failure.source ? failure.source + (failure.line ? ":" + failure.line : "") : ""
  return createElement(
    "section",
    { id: "docs-dev-error", role: "alert", style: panel },
    createElement("strong", null, "Build failed: " + failure.code),
    createElement("p", null, failure.message),
    where && createElement("p", null, where),
    createElement("p", null, "The page shows the last good build. Save a fix to rebuild."),
  )
}
