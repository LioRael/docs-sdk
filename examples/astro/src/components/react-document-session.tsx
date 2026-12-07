/** @jsxImportSource react */
import { useEffect, useMemo, useRef } from "react"
import { useIslandContext, useIslands } from "@docs-sdk-dev/react/client"
import { islands } from "virtual:docs/modules"
import type { DocumentSessionSnapshot } from "@docs-sdk-dev/web/islands"

export default function DocumentSession() {
  const marker = useRef<HTMLSpanElement | null>(null)
  const surface = useRef<HTMLElement | null>(null)
  const saved = useRef<DocumentSessionSnapshot | undefined>(undefined)
  const context = useIslandContext()
  const options = useMemo(() => ({ contextValues: context?.contentValues }), [context])
  useEffect(() => {
    surface.current =
      marker.current?.closest("[data-docs-page]") ??
      marker.current?.ownerDocument.querySelector("[data-docs-page]") ??
      null
  }, [])
  const session = useIslands(surface, islands, options)
  return (
    <span ref={marker}>
      <button
        onClick={async () => {
          saved.current = await session.current?.snapshot()
        }}
      >
        Save instance state
      </button>
      <button
        onClick={() => {
          if (saved.current) void session.current?.restore(saved.current)
        }}
      >
        Restore instance state
      </button>
    </span>
  )
}
