import { createSignal } from "solid-js"
import type { Context } from "@docs-sdk-dev/core"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"
import "./_shared/demo.css"

export default function ReadingPreferenceExample() {
  const [context, setContext] = createSignal<Context>({ mode: "quick" })
  const subscriptions = new Set<() => void>()
  const behavior = createReadingPreferences(
    { mode: { values: ["quick", "detailed"] } },
    {
      read: context,
      change(name, value) {
        setContext((previous) => ({ ...previous, [name]: value }))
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
  return (
    <div class="framework-demo">
      <Reading.Mode behavior={behavior} label="Reading mode" />
      <output>
        {context().mode === "quick"
          ? "Publish a revision."
          : "Publish the verified manifest, documents, and search index as one revision."}
      </output>
    </div>
  )
}
