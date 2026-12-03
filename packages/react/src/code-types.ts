"use client"

import { useEffect } from "react"
import { mountCodeTypes } from "@docs-sdk-dev/web/code-types"

/** Shows the types in the page's Twoslash code blocks to pointer and keyboard readers. Renders nothing. */
export function CodeTypes(): null {
  useEffect(() => {
    const controller = new AbortController()
    mountCodeTypes(controller.signal)
    return () => controller.abort()
  }, [])
  return null
}
