"use client"

import { useActionState, useEffect, useState } from "react"
import { useIslandContext } from "@docs-sdk-dev/react/client"
import { readPublishedGuide } from "./author-action"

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

export function PublishedGuideForm() {
  const [message, submit, pending] = useActionState(
    readPublishedGuide,
    "Choose a guide to read from the publication.",
    "/guide/native-author/",
  )
  return (
    <form action={submit}>
      <label>
        Published guide
        <select name="guide" defaultValue="start">
          <option value="start">Getting started</option>
          <option value="reference">Reference</option>
        </select>
      </label>
      <button type="submit" disabled={pending}>
        Read guide on the server
      </button>
      <p role="status">{message}</p>
    </form>
  )
}
