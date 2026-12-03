import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import { createMemo, Loading, useContext } from "solid-js"
import { DocsProvider, type DocsRuntime } from "@docs-sdk-dev/solid"
import { Document, useCurrentDocument } from "@docs-sdk-dev/solid/document"
import type { Identity } from "@docs-sdk-dev/core"

function HelpArticle(props: { href?: (route: string) => string | undefined }) {
  const current = useCurrentDocument()
  const runtime = useContext(DocsProvider)
  async function search(text: string, identity: Identity, limit: number, signal?: AbortSignal) {
    const hits = await runtime.search(text, { context: identity.dimensions, limit, signal })
    const href = props.href
    if (!href) return hits
    return hits.flatMap((hit) => {
      const route = href(hit.route)
      return route ? [{ ...hit, route }] : []
    })
  }
  const related = createMemo(async () =>
    search(current().document.title, current().document.identity, 3),
  )
  return (
    <>
      <Document.Title />
      <Document.Description />
      <Document.Content loading={<p>Loading article…</p>} />
      <SectionSearch
        label="Search help"
        empty={(query) => (query ? "No matching sections" : "Search this publication")}
        failure="Search unavailable"
        search={(text, signal) => search(text, current().document.identity, 8, signal)}
        navigate={(route) => location.assign(route)}
      />
      <Loading>
        <nav aria-label="Related sections">
          {related().map((hit) => (
            <a href={hit.route}>{hit.heading || hit.title} </a>
          ))}
        </nav>
      </Loading>
    </>
  )
}

export function ProductHelp(props: {
  runtime: DocsRuntime
  identity: Identity
  href?: (route: string) => string | undefined
}) {
  return (
    <DocsProvider value={props.runtime}>
      <aside aria-label="Product help">
        <Document.Root
          identity={props.identity}
          fallback={() => <p>Help unavailable for this edition.</p>}
        >
          <HelpArticle href={props.href} />
        </Document.Root>
      </aside>
    </DocsProvider>
  )
}
