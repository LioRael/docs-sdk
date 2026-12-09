/** @jsxImportSource react */
"use client"

import { useState } from "react"
import type { Context } from "@docs-sdk-dev/core"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/react/reading"
import "./_shared/demo.css"

export default function ReadingPreferenceExample() {
  const [context, setContext] = useState<Context>({ mode: "quick" })
  const [behavior] = useState(() => {
    let current: Context = { mode: "quick" }
    const subscriptions = new Set<() => void>()
    return createReadingPreferences(
      { mode: { values: ["quick", "detailed"] } },
      {
        read: () => current,
        change(name, value) {
          current = { ...current, [name]: value }
          setContext(current)
          subscriptions.forEach((notify) => notify())
        },
        subscribe(_name, notify) {
          subscriptions.add(notify)
          return () => {
            subscriptions.delete(notify)
          }
        },
      },
    )
  })
  return (
    <div className="framework-demo">
      <Reading.Mode behavior={behavior} label="Reading mode" />
      <output>
        {context.mode === "quick"
          ? "Publish a revision."
          : "Publish the verified manifest, documents, and search index as one revision."}
      </output>
    </div>
  )
}
