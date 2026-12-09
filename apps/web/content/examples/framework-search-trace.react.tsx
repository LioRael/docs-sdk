/** @jsxImportSource react */
"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { useSearchBehavior } from "@docs-sdk-dev/react/search"
import { exampleContext, openRuntime, type PreviewContextProps } from "./_shared/publication"
import "./_shared/demo.css"

function usePublicationSearch(limit: number, docsContext?: PreviewContextProps["docsContext"]) {
  const runtime = useRef<ReturnType<typeof openRuntime>>(null)
  const lifetime = useRef<AbortController>(null)
  useEffect(
    () => () => {
      lifetime.current?.abort()
      lifetime.current = null
      runtime.current = null
    },
    [],
  )
  return async (query: string, signal?: AbortSignal) => {
    const controller = (lifetime.current ??= new AbortController())
    runtime.current ??= openRuntime(controller.signal).catch((error) => {
      if (lifetime.current === controller) runtime.current = null
      throw error
    })
    return (await runtime.current).search(query, {
      signal,
      limit,
      context: exampleContext(docsContext),
    })
  }
}

export default function SearchTraceExample({ docsContext }: PreviewContextProps = {}) {
  const find = usePublicationSearch(5, docsContext)
  const [trace, setTrace] = useState<string[]>(["idle"])
  const [selected, setSelected] = useState("")
  const search = useSearchBehavior({
    search: (text, { signal }) => find(text, signal),
    historyLimit: 5,
    select: (hit) => setSelected(hit.route),
  })
  useEffect(() => {
    setTrace((previous) =>
      previous.at(-1) === search.status ? previous : [...previous.slice(-5), search.status],
    )
  }, [search.status])
  return (
    <div className="framework-demo">
      <Field>
        <FieldLabel>Search the current publication</FieldLabel>
        <Input
          value={search.text}
          onValueChange={(value) => {
            void search.query(value)
          }}
        />
      </Field>
      <div className="framework-actions">
        <Button
          onClick={() => {
            void search.retry()
          }}
        >
          Retry
        </Button>
        <Button
          onClick={() => {
            void search.query("")
          }}
        >
          Clear
        </Button>
        <Button
          disabled={!search.results[0]}
          onClick={() => {
            const hit = search.results[0]
            if (hit) search.select(hit)
          }}
        >
          Select first result
        </Button>
      </div>
      <output aria-label="Search event trace">{trace.join(" → ")}</output>
      <dl>
        <dt>Results</dt>
        <dd>{search.results.length}</dd>
        <dt>Selected route</dt>
        <dd>{selected || "None"}</dd>
        <dt>History</dt>
        <dd>{search.history.join(", ") || "None"}</dd>
      </dl>
    </div>
  )
}
