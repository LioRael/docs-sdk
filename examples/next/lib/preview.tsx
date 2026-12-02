"use client"

import { useRef } from "react"
import { createIslandLoader, defineIslandAdapter, useIslands } from "@docs-sdk-dev/react/client"

const registry = {
  Counter: createIslandLoader(defineIslandAdapter<typeof import("../site/counter")>({
    id: "solid-counter",
    async mount({ host, module }) {
      const { render } = await import("@solidjs/web")
      return { dispose: render(() => module.default(), host) }
    },
  }), () => import("../site/counter")),
}
const options = { activateLabel: () => "Open Solid counter" }

export function PreviewBindings() {
  const root = useRef<HTMLElement | null>(null)
  useIslands(root, registry, options)
  return <span hidden ref={element => { root.current = element?.closest<HTMLElement>("[data-docs-page]") ?? null }} />
}
