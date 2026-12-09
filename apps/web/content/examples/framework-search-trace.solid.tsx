import { createSignal, onCleanup } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Field, FieldLabel } from "@ui-sdk/solid/field"
import { Input } from "@ui-sdk/solid/input"
import type { DocsRuntime } from "@docs-sdk-dev/solid"
import { createSearchStore } from "@docs-sdk-dev/solid/search"
import { exampleContext, openRuntime, type PreviewContextProps } from "./_shared/publication"
import "./_shared/demo.css"

export default function SearchTraceExample({ docsContext }: PreviewContextProps = {}) {
  let publication: Promise<DocsRuntime> | undefined
  const lifetime = new AbortController()
  const search = createSearchStore({
    async search(text, { signal }) {
      publication ??= openRuntime(lifetime.signal).catch((error) => {
        publication = undefined
        throw error
      })
      return (await publication).search(text, {
        signal,
        limit: 5,
        context: exampleContext(docsContext),
      })
    },
    historyLimit: 5,
    select: (hit) => {
      setSelected(hit.route)
    },
  })
  const [state, setState] = createSignal(search.snapshot())
  const [trace, setTrace] = createSignal<string[]>(["idle"])
  const [selected, setSelected] = createSignal("")
  const unsubscribe = search.subscribe(() => {
    const snapshot = search.snapshot()
    setState(snapshot)
    setTrace((previous) =>
      previous.at(-1) === snapshot.status ? previous : [...previous.slice(-5), snapshot.status],
    )
  })
  onCleanup(() => {
    lifetime.abort()
    unsubscribe()
    search.destroy()
  })
  return (
    <div class="framework-demo">
      <Field>
        <FieldLabel>Search the current publication</FieldLabel>
        <Input
          value={state().text}
          onValueChange={(value) => {
            void search.query(value)
          }}
        />
      </Field>
      <div class="framework-actions">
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
          disabled={!state().results[0]}
          onClick={() => {
            const hit = state().results[0]
            if (hit) search.select(hit)
          }}
        >
          Select first result
        </Button>
      </div>
      <output aria-label="Search event trace">{trace().join(" → ")}</output>
      <dl>
        <dt>Results</dt>
        <dd>{state().results.length}</dd>
        <dt>Selected route</dt>
        <dd>{selected() || "None"}</dd>
        <dt>History</dt>
        <dd>{state().history.join(", ") || "None"}</dd>
      </dl>
    </div>
  )
}
