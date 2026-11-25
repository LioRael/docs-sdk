import { renderToString } from "@solidjs/web"
import type { Document } from "@docs-sdk-dev/core"
import { createNavigation } from "@docs-sdk-dev/core/reader"

// One grouping per document list, reused for every page of the build.
const navigations = new WeakMap<readonly Document[], ReturnType<typeof createNavigation>>()

export function htmlPage(document: Document, documents: Document[], revision: string, assets: { script?: string; styles: string[] }) {
  let navigator = navigations.get(documents)
  if (!navigator) navigations.set(documents, navigator = createNavigation(documents))
  const navigation = navigator.for(document)
  const page = renderToString(() => <html lang={document.identity.dimensions.locale ?? "en"}>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="docs-build" content={revision} />
      <title>{document.title} · Docs SDK</title>
      {document.description && <meta name="description" content={document.description} />}
      {assets.styles.map(style => <link rel="stylesheet" href={style} />)}
      {assets.script && <script type="module" src={assets.script}></script>}
    </head>
    <body>
      <a class="skip" href="#main">Skip to content</a>
      <header class="bar">
        <a class="brand" href="/">Docs SDK</a>
        <nav aria-label="Primary">
          {navigation.groups.map(group => <a aria-current={group.scope === document.identity.scope ? "true" : undefined}
            href={group.items[0]!.route}>{group.label}</a>)}
        </nav>
        <div class="search" data-docs-search data-docs-context={JSON.stringify(document.identity.dimensions)} hidden>
          <button type="button">Search</button>
        </div>
        <a class="manifest" href="/manifest.json">Manifest ↗</a>
      </header>
      <div class="layout">
        <nav class="sidebar" aria-label="Documentation">
          {navigation.groups.map(group => <div class="nav-group">
            <p>{group.label}</p>
            {group.items.map(item => <a aria-current={item.current ? "page" : undefined} href={item.route}>{item.title}</a>)}
          </div>)}
        </nav>
        <main id="main">
          <p class="scope">{document.identity.scope}</p>
          <h1>{document.title}</h1>
          {navigation.editions.length > 0 && <nav class="editions" aria-label="Editions">
            {navigation.editions.map(edition => <a aria-current={edition.current ? "page" : undefined} href={edition.route}
              hreflang={edition.dimensions.locale}>{edition.label}</a>)}
          </nav>}
          {document.sections.map(section =>
            <section id={section.id} aria-labelledby={section.title ? `${section.id}-heading` : undefined}>
              {section.title && <h2 id={`${section.id}-heading`}>{section.title}</h2>}
              {section.artifacts.map(artifact => <>
                <div class="prose" innerHTML={artifact.html}></div>
                {artifact.example && <div class="example" data-docs-example={artifact.example.source} data-docs-example-name={artifact.example.id}></div>}
              </>)}
            </section>)}
        </main>
        <aside class="outline">
          <nav aria-label="On this page">
            {document.sections.some(section => section.title) && <p>On this page</p>}
            {document.sections.filter(section => section.title).map(section =>
              <a href={`#${section.id}`}>{section.title}</a>)}
          </nav>
          <a class="download" href={`/content${document.route}index.md`}>Read as Markdown ↗</a>
        </aside>
      </div>
    </body>
  </html>)
  return "<!doctype html>\n" + page
}
