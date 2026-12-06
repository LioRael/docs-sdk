"use client"

/** @jsxImportSource react */
import { useEffect, useMemo, useRef } from "react"
import {
  createIslandLoader,
  defineIslandAdapter,
  useIslandContext,
  useIslands,
} from "@docs-sdk-dev/react/client"
import type { DocumentSessionSnapshot } from "@docs-sdk-dev/web/islands"

const registry = {
  DocumentCounter: createIslandLoader(
    defineIslandAdapter({
      id: "document-counter",
      mount({ host, context: _context, documentValue, bindings }) {
        const input = bindings?.value
        const bound = input?.scope && documentValue?.({ kind: input.scope, key: input.key }, true)
        if (!bound) throw new Error("Missing instance binding.")
        const button = host.ownerDocument.createElement("button")
        button.textContent = "Increase instance radius"
        button.onclick = () => {
          const current = bound.controller.get(bound.key)
          if (typeof current === "number") bound.controller.set(bound.key, current + 1)
        }
        host.append(button)
        return { dispose: () => button.remove() }
      },
    }),
    async () => null,
  ),
}

export default function DocumentSession() {
  const marker = useRef<HTMLSpanElement | null>(null)
  const surface = useRef<HTMLElement | null>(null)
  const saved = useRef<DocumentSessionSnapshot | undefined>(undefined)
  const context = useIslandContext()
  const options = useMemo(() => ({ contextValues: context?.contentValues }), [context])
  useEffect(() => {
    surface.current =
      marker.current?.closest("[data-docs-page]") ??
      marker.current?.parentElement?.querySelector("[data-docs-page]") ??
      null
  }, [])
  const session = useIslands(surface, registry, options)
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
