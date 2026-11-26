import { renderToString } from "@solidjs/web"
import type { Document } from "@docs-sdk-dev/core"
import { createNavigation, editSource, localeAlternates, pageOutline } from "@docs-sdk-dev/core/reader"
import { clientLabelKeys, labelsFor } from "./labels.ts"

// One grouping per document list, reused for every page of the build.
const navigations = new WeakMap<readonly Document[], ReturnType<typeof createNavigation>>()

const alternatesOf = new WeakMap<readonly Document[], ReturnType<typeof localeAlternates>>()

/**
 * Render one page under the site's title. With `site.root` (the validated site URL without a trailing slash), the head
 * names the page's canonical URL and its locale editions as hreflang alternates; both must be absolute, so they are
 * omitted without it.
 */
/**
 * Wrap each table so a wide one scrolls inside its own box instead of widening the page on narrow screens. The box is
 * focusable, so keyboard users can scroll it, and named, as focusable regions must be. Sanitized HTML writes tables
 * as a bare `<table>` tag.
 */
const escapeAttribute = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")
export const scrollableTables = (html: string, label: string) => html.includes("<table>")
  ? html.replaceAll("<table>", `<div class="table-scroll" role="region" tabindex="0" aria-label="${escapeAttribute(label)}"><table>`).replaceAll("</table>", "</table></div>")
  : html

/** Sites with more navigation links than this list only the current group's pages; smaller sites list every page. */
export const compactNavigationAbove = 200

export function htmlPage(document: Document, documents: Document[], revision: string, assets: { script?: string; styles: string[] },
  site: { root?: string; title: string; labels?: Record<string, Record<string, unknown>>; search?: Record<string, string>; editUrl?: string; image?: string }) {
  const siteRoot = site.root
  const lang = document.identity.dimensions.locale ?? "en"
  const labels = labelsFor(lang, site.labels)
  const clientLabels = JSON.stringify(Object.fromEntries(clientLabelKeys.map(key => [key, labels[key]])))
  let navigator = navigations.get(documents)
  if (!navigator) navigations.set(documents, navigator = createNavigation(documents))
  let alternates = alternatesOf.get(documents)
  if (!alternates && siteRoot) alternatesOf.set(documents, alternates = localeAlternates(documents))
  const navigation = navigator.for(document)
  // Every page carries its navigation, so listing every page on every page makes a site grow with its page count
  // squared. Above this many links, only the current group is listed in full.
  const compact = navigation.groups.reduce((total, group) => total + group.items.length, 0) > compactNavigationAbove
  const outline = pageOutline(document)
  const source = site.editUrl && editSource(document)
  const edit = source ? site.editUrl!.replaceAll("{path}", source.split("/").map(encodeURIComponent).join("/")) : undefined
  // The navigation label of the page's scope; pages outside the navigation, such as the 404 page, show none.
  const scope = navigation.groups.find(group => group.scope === document.identity.scope)?.label
  const page = renderToString(() => <html lang={lang}>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="docs-build" content={revision} />
      <title>{document.title} · {site.title}</title>
      {document.description && <meta name="description" content={document.description} />}
      {siteRoot && <link rel="canonical" href={siteRoot + document.route} />}
      {/* Link previews in chat apps and social networks read Open Graph; the URL needs site.url, as canonical does. */}
      <meta property="og:type" content="article" />
      <meta property="og:site_name" content={site.title} />
      <meta property="og:title" content={document.title} />
      {document.description && <meta property="og:description" content={document.description} />}
      {siteRoot && <meta property="og:url" content={siteRoot + document.route} />}
      {site.image && <meta property="og:image" content={site.image} />}
      <meta name="twitter:card" content={site.image ? "summary_large_image" : "summary"} />
      {siteRoot && (alternates?.get(document.key) ?? []).map(link =>
        <link rel="alternate" hreflang={link.locale} href={siteRoot + link.route} />)}
      {/* Marks the page as scripted before it paints, so phones show the collapsed menu at once instead of the open list. */}
      <script innerHTML={'document.documentElement.classList.add("js")'}></script>
      {assets.styles.map(style => <link rel="stylesheet" href={style} />)}
      {assets.script && <script type="module" src={assets.script}></script>}
    </head>
    <body data-docs-labels={clientLabels}>
      <a class="skip" href="#main">{labels.skipToContent}</a>
      <header class="bar">
        <a class="brand" href="/">{site.title}</a>
        <nav aria-label={labels.primaryNavigation}>
          {navigation.groups.map(group => <a aria-current={group.scope === document.identity.scope ? "true" : undefined}
            href={group.items[0]!.route}>{group.label}</a>)}
        </nav>
        <div class="search" data-docs-search data-docs-context={JSON.stringify(document.identity.dimensions)}
          data-docs-search-index={site.search?.[lang] ?? "/search.json"} hidden>
          <button type="button">{labels.search}</button>
        </div>
        <a class="manifest" href="/manifest.json">{labels.manifest}</a>
      </header>
      <div class="layout">
        <nav class="sidebar" aria-label={labels.documentationNavigation}>
          {/* Open in the HTML, so the list is there without JavaScript; on phones the client closes it behind Menu. */}
          <details class="nav-menu" open>
            <summary>{labels.menu}</summary>
            <div class="nav-groups">
              {navigation.groups.map(group => compact && !group.items.some(item => item.current)
                // A large site lists only the current group's pages; another group is one link to its first page.
                ? <div class="nav-group" data-collapsed><p><a href={group.items[0]!.route}>{group.label}</a></p></div>
                : <div class="nav-group">
                  <p>{group.label}</p>
                  {group.items.map(item => <a aria-current={item.current ? "page" : undefined} href={item.route}>{item.title}</a>)}
                </div>)}
            </div>
          </details>
        </nav>
        <main id="main">
          {scope && <p class="scope">{scope}</p>}
          <h1>{document.title}</h1>
          {navigation.editions.length > 0 && <nav class="editions" aria-label={labels.editions}>
            {navigation.editions.map(edition => <a aria-current={edition.current ? "page" : undefined} href={edition.route}
              hreflang={edition.dimensions.locale}>{edition.label}</a>)}
          </nav>}
          {document.sections.map(section =>
            <section id={section.id} aria-labelledby={section.title ? `${section.id}-heading` : undefined}>
              {section.title && <h2 id={`${section.id}-heading`}>{section.title}</h2>}
              {section.artifacts.map(artifact => <>
                <div class="prose" innerHTML={scrollableTables(artifact.html, labels.table)}></div>
                {artifact.example && <div class="example" data-docs-example={artifact.example.source} data-docs-example-name={artifact.example.id}></div>}
              </>)}
            </section>)}
          {(navigation.previous || navigation.next) && <nav class="pager" aria-label={labels.pagination}>
            {navigation.previous && <a rel="prev" href={navigation.previous.route}><span>{labels.previousPage}</span>{navigation.previous.title}</a>}
            {navigation.next && <a rel="next" href={navigation.next.route}><span>{labels.nextPage}</span>{navigation.next.title}</a>}
          </nav>}
        </main>
        <aside class="outline">
          <nav aria-label={labels.onThisPage}>
            {outline.length > 0 && <p>{labels.onThisPage}</p>}
            {outline.map(item => <a href={`#${item.anchor}`} data-level={item.level}>{item.text}</a>)}
          </nav>
          <a class="download" href={`/content${document.route}index.md`}>{labels.readAsMarkdown}</a>
          {edit && <a class="edit" href={edit}>{labels.editPage}</a>}
        </aside>
      </div>
    </body>
  </html>)
  return "<!doctype html>\n" + page
}
