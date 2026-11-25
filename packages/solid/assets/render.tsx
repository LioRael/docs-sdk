import { renderToString } from "@solidjs/web"
import type { Document } from "@docs-sdk-dev/core"

export function htmlPage(document: Document, documents: Document[], revision: string, assets: { script?: string; styles: string[] }) {
  const examples = document.sections.some(section => section.artifacts.some(artifact => artifact.example))
  const groups = [...new Set(documents.map(page => page.identity.scope))]
  const guides = documents.find(page => page.identity.scope === "guide")
  const releases = documents.find(page => page.identity.scope === "releases")
  const page = renderToString(() => <html lang={document.identity.dimensions.locale ?? "en"}>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="docs-build" content={revision} />
      <title>{document.title} · Docs SDK</title>
      {assets.styles.map(style => <link rel="stylesheet" href={style} />)}
      {examples && assets.script && <script type="module" src={assets.script}></script>}
    </head>
    <body>
      <a class="skip" href="#main">Skip to content</a>
      <header class="bar">
        <a class="brand" href="/">Docs SDK</a>
        <nav aria-label="Primary">
          <a href={guides?.route ?? "/"}>Docs</a>
          {releases && <a href={releases.route}>Releases</a>}
        </nav>
        <a class="manifest" href="/manifest.json">Manifest ↗</a>
      </header>
      <div class="layout">
        <nav class="sidebar" aria-label="Documentation">
          {groups.map(group => <div class="nav-group">
            <p>{group === "guide" ? "Guide" : group === "components" ? "Components" : group === "releases" ? "Releases" : group}</p>
            {documents.filter(page => page.identity.scope === group).map(page =>
              <a aria-current={page.key === document.key ? "page" : undefined} href={page.route}>{page.title}</a>)}
          </div>)}
        </nav>
        <main id="main">
          <p class="scope">{document.identity.scope}</p>
          <h1>{document.title}</h1>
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
