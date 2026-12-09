import { onCleanup } from "solid-js"
import type { DocsRuntime } from "@docs-sdk-dev/solid"
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import { exampleContext, openRuntime, type PreviewContextProps } from "./_shared/publication"
import "./framework-search.css"

export default function SearchExample({ docsContext }: PreviewContextProps = {}) {
  let runtime: Promise<DocsRuntime> | undefined
  const lifetime = new AbortController()
  onCleanup(() => lifetime.abort())
  async function search(query: string, signal: AbortSignal) {
    runtime ??= openRuntime(lifetime.signal).catch((error) => {
      runtime = undefined
      throw error
    })
    const opened = await runtime
    return opened.search(query, { signal, limit: 6, context: exampleContext(docsContext) })
  }
  return (
    <div class="framework-search">
      <SectionSearch
        label="Search the current publication"
        placeholder="Try document, rendering, or feedback"
        search={search}
        navigate={(route) => {
          location.href = route
        }}
      />
    </div>
  )
}
