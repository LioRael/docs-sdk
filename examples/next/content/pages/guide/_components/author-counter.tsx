"use client"

import { useEffect, useState } from "react"
import { useIslandContext } from "@docs-sdk-dev/react/client"

export function AuthorCounter() {
  const [count, setCount] = useState(0)
  const bridge = useIslandContext()
  useEffect(() => {
    document.documentElement.dataset.authorCounter = "mounted"
    return () => {
      delete document.documentElement.dataset.authorCounter
    }
  }, [])
  return (
    <button
      type="button"
      onClick={() => setCount(count + 1)}
      data-context-ready={bridge !== undefined}
    >
      Next author count {count}
    </button>
  )
}
