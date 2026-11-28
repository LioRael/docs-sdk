import { SectionSearch } from "@docs-sdk-dev/framework-solid/search-ui"
import { createMemo, Loading, useContext } from "solid-js"
import { DocsProvider, createDocsRuntime, useDocument } from "@docs-sdk-dev/framework-solid"
import type { Identity } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/core/reader"

function HelpArticle(props: { identity: Identity }) {
  const resolve = useDocument(() => props.identity)
  const runtime = useContext(DocsProvider)
  const related = createMemo(async () => {
    const result = resolve()
    if (result.status !== "exact") return []
    return runtime.search(result.document.title, { context: result.document.identity.dimensions, limit: 3 })
  })
  const body = createMemo(async () => {
    const result = resolve()
    return result.status === "exact" ? (await result.read())?.markdown : undefined
  })
  const article = () => {
    const result = resolve()
    if (result.status !== "exact") return <p>Help unavailable for this edition.</p>
    return <article><h1>{result.document.title}</h1><p>{result.document.description}</p>
      <Loading fallback={<p>Loading article…</p>}><pre>{body()}</pre></Loading>
      <SectionSearch label="Search help" empty={query => query ? "No matching sections" : "Search this publication"} failure="Search unavailable"
        search={text => runtime.search(text, { context: result.document.identity.dimensions, limit: 8 })}
        navigate={route => location.assign(route)} />
      <Loading><nav aria-label="Related sections">{related().map(hit => <a href={hit.route}>{hit.heading || hit.title} </a>)}</nav></Loading>
    </article>
  }
  return <aside aria-label="Product help">{article()}</aside>
}

export function ProductHelp(props: { manifest: Manifest; readText: (path: string) => Promise<string>; identity: Identity }) {
  return <DocsProvider value={createDocsRuntime(props.manifest, props.readText)}>
    <HelpArticle identity={props.identity} />
  </DocsProvider>
}
