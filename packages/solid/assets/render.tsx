import { createDocumentPresenter } from "@docs-sdk-dev/framework-solid"
import { renderToString, type JSX } from "@solidjs/web"
import type { Document, EditionPolicy } from "@docs-sdk-dev/core"
import { createEditions, editionParts, editSource, englishEditionText, localeAlternates, localizedTitles, type EditionPart, type Editions, type EditionText, type LocalizedText, type NavigationItem, type NavigationNode } from "@docs-sdk-dev/core/reader"
import theme from "virtual:docs-theme"
import type { ThemeRegionProps, SiteRenderTheme } from "@docs-sdk-dev/solid"
import renderMath from "virtual:docs-math"
import { highlightHtml } from "./highlight.ts"
import { clientLabelKeys, fill, labelsFor, type Labels } from "./labels.ts"

// One grouping per document list, reused for every page of the build.
// One navigation per page locale, since section titles may differ by language.
const navigations = new WeakMap<readonly Document[], Map<string, ReturnType<typeof createDocumentPresenter>>>()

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

/** A scope's first page: its own, or the first one nested in it. */
/** The words of edition parts in the page's language: the site's labels, with languages named in their own language. */
const editionText = (labels: Labels): EditionText => ({
  ...englishEditionText,
  dimension: name => name === "version" ? labels.editionVersion : name === "locale" ? labels.editionLocale : englishEditionText.dimension(name),
  unavailable: value => fill(labels.editionUnavailable, { value }),
  fallback: (value, original) => fill(labels.editionFallback, { value, target: original }),
  allEditions: labels.allEditions,
})
/** Render one edition part from Core as it is: its element, its attributes, its text. */
const EditionPart = (props: { part: EditionPart }) => props.part.element === "a"
  ? <a {...props.part.attrs}>{props.part.text}</a> : <span {...props.part.attrs}>{props.part.text}</span>
const editionModels = new WeakMap<readonly Document[], Editions<Document>>()

function firstRoute(node: NavigationNode): string | undefined {
  if (node.items.length) return node.items[0]!.route
  for (const child of node.children) {
    const route = firstRoute(child)
    if (route) return route
  }
}

export function htmlPage(document: Document, documents: Document[], revision: string, assets: { theme?: SiteRenderTheme; script?: string; styles: string[]; diagramScript?: string },
  site: { root?: string; title: string; labels?: Record<string, Record<string, unknown>>; search?: Record<string, string>; editUrl?: string; image?: string; sidebar?: "all" | "section" | "window" | "auto"; titles?: Record<string, LocalizedText>; dimensions?: readonly string[]; editions?: EditionPolicy }) {
  const siteRoot = site.root
  const lang = document.identity.dimensions.locale ?? "en"
  const labels = labelsFor(lang, site.labels)
  const clientLabels = JSON.stringify(Object.fromEntries(clientLabelKeys.map(key => [key, labels[key]])))
  let byLocale = navigations.get(documents)
  if (!byLocale) navigations.set(documents, byLocale = new Map())
  const locale = document.identity.dimensions.locale ?? ""
  let navigator = byLocale.get(locale)
  if (!navigator) byLocale.set(locale, navigator = createDocumentPresenter(documents, {
    labels: localizedTitles(site.titles, document.identity.dimensions.locale, site.editions?.defaultLocale),
    dimensions: site.dimensions, editions: site.editions }))
  let alternates = alternatesOf.get(documents)
  if (!alternates && siteRoot) alternatesOf.set(documents, alternates = localeAlternates(documents))
  const { navigation, outline } = navigator(document)
  // Edition switching is Core's Editions primitive; this adapter only renders its parts.
  let editionModel = editionModels.get(documents)
  if (!editionModel) {
    editionModel = createEditions(documents, { dimensions: site.dimensions, editions: site.editions })
    editionModels.set(documents, editionModel)
  }
  const editions = editionParts(editionModel.state(document), editionText(labels), site.dimensions)
  // Every page carries its navigation, so listing every page on every page makes a site grow with its page count
  // squared. With sidebar "section", as in Lenso Docs, a page lists only its own section and path in full.
  const windowed = site.sidebar === "window" || site.sidebar === "auto" &&
    navigation.groups.reduce((total, group) => total + group.items.length, 0) > 100
  const compact = site.sidebar === "section" || windowed
  // A page with layout: home in its frontmatter opens the site: the site's name, the page's description as the lead,
  // its actions, then its content. Everything it shows is also in the page's Markdown, except the actions' links.
  const home = document.meta?.layout === "home"
  const actions = home && Array.isArray(document.meta?.actions) ? (document.meta.actions as unknown[]).flatMap(item =>
    typeof item === "object" && item !== null && typeof (item as { text?: unknown }).text === "string" && typeof (item as { href?: unknown }).href === "string"
      ? [item as { text: string; href: string }] : []) : []
  const source = site.editUrl && editSource(document)
  const edit = source ? site.editUrl!.replaceAll("{path}", source.split("/").map(encodeURIComponent).join("/")) : undefined
  // The navigation label of the page's scope; pages outside the navigation, such as the 404 page, show none.
  const scope = navigation.groups.find(group => group.scope === document.identity.scope)?.label
  const link = (item: NavigationItem) => <a aria-current={item.current ? "page" : undefined} href={item.route}>{item.title}</a>
  function siblings<T>(items: readonly T[], active: (item: T) => boolean, render: (item: T) => JSX.Element) {
    const size = 20
    if (!windowed || items.length <= size) return items.map(render)
    const current = Math.max(0, items.findIndex(active))
    const start = current - current % size
    const end = Math.min(start + size, items.length)
    const result: JSX.Element[] = []
    if (start > 0) {
      if (start > 1) result.push(render(items[0]!), <span aria-hidden="true">…</span>)
      result.push(render(items[start - 1]!))
    }
    result.push(...items.slice(start, end).map(render))
    if (end < items.length) {
      result.push(render(items[end]!))
      if (end < items.length - 1) {
        if (end < items.length - 2) result.push(<span aria-hidden="true">…</span>)
        result.push(render(items[items.length - 1]!))
      }
    }
    return result
  }
  const links = (items: readonly NavigationItem[]) => siblings(items, item => !!item.current, link)
  const activeNode = (node: NavigationNode) => node.active
  // As in Lenso Docs, a nested scope is a folder, open only on the current page's path, so deep trees stay short and
  // still open without JavaScript.
  const folder = (node: NavigationNode): JSX.Element => compact && !node.active
    // On a large site a folder off the current path is one link, like another section, rather than all its pages.
    ? <div class="nav-folder" data-collapsed><a href={firstRoute(node)}>{node.label}</a></div>
    : <details class="nav-folder" open={node.active || undefined}>
      <summary>{node.label}</summary>{links(node.items)}{siblings(node.children, activeNode, folder)}
    </details>
  const groups = () => <div class="nav-groups">
    {siblings(navigation.sections, activeNode, section => compact && !section.active
      // A large site lists only the current section's pages; another section is one link to its first page.
      ? <div class="nav-group" data-collapsed><p><a href={firstRoute(section)}>{section.label}</a></p></div>
      : <div class="nav-group">
        <p>{section.label}</p>
        {links(section.items)}{siblings(section.children, activeNode, folder)}
      </div>)}
  </div>
  const fallback = (props: ThemeRegionProps) => props.children
  const Header = theme.Header ?? fallback, Sidebar = theme.Sidebar ?? fallback
  const Outline = theme.Outline ?? fallback, Footer = theme.Footer ?? fallback
  const ArticleHeader = theme.ArticleHeader ?? fallback, Pagination = theme.Pagination ?? fallback
  const appearance = assets.theme?.appearance ?? "system"
  const region = { document, navigation, siteTitle: site.title, locale: lang }
  const page = renderToString(() => <html lang={lang} data-docs-appearance-default={appearance}
    data-docs-theme={appearance === "system" ? undefined : appearance} data-docs-preset={assets.theme?.preset}
    data-docs-density={assets.theme?.density} data-docs-contrast={assets.theme?.contrast}>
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
      <script innerHTML={'try{const p=localStorage.getItem("docs-sdk:appearance"),r=document.documentElement;if(p==="system")r.removeAttribute("data-docs-theme");else if(p==="light"||p==="dark")r.dataset.docsTheme=p}catch{}'}></script>
      {assets.styles.map(style => <link rel="stylesheet" href={style} />)}
      {assets.diagramScript && document.sections.some(section => section.artifacts.some(
        artifact => artifact.html.includes('<pre><code class="language-mermaid">'))) &&
        <script defer data-docs-mermaid src={assets.diagramScript}></script>}
      {assets.script && <script type="module" src={assets.script}></script>}
    </head>
    <body data-docs-labels={clientLabels}>
      <a class="skip" href="#main">{labels.skipToContent}</a>
      <Header {...region}><header class="bar" data-slot="docs-header">
        <a class="brand" href="/">{site.title}</a>
        <nav aria-label={labels.primaryNavigation}>
          {siblings(navigation.sections, activeNode, section => <a aria-current={section.active ? "true" : undefined}
            href={firstRoute(section)}>{section.label}</a>)}
        </nav>
        <div class="search" data-docs-search data-docs-context={JSON.stringify(document.identity.dimensions)}
          data-docs-search-index={site.search?.[lang] ?? site.search?.all ?? "/search/all/"} hidden />
      </header></Header>
      <div class="layout" data-layout={home ? "home" : undefined}>
        <Sidebar {...region}><nav data-slot="docs-sidebar" class="sidebar" aria-label={labels.documentationNavigation}>
          {/* As in Lenso Docs, the groups are written twice: open for wider screens, and inside a closed Menu for
              phones. CSS shows one of them, so phones start at the content with or without JavaScript. */}
          <div class="nav-desktop">{groups()}</div>
          <details class="nav-mobile">
            <summary>{labels.menu}</summary>
            {groups()}
          </details>
        </nav></Sidebar>
        <main id="main">
          <ArticleHeader {...region}>{home ? <header class="hero">
            <h1>{site.title}</h1>
            {document.description && <p class="lead">{document.description}</p>}
            {actions.length > 0 && <div class="actions">
              {actions.map((action, index) => <a class="action" data-primary={index === 0 ? "" : undefined} href={action.href}>{action.text}</a>)}
            </div>}
          </header> : <>
            {scope && <p class="scope">{scope}</p>}
            <h1>{document.title}</h1>
          </>}</ArticleHeader>
          {editions.dimensions.length > 0 || editions.list ? <div {...editions.root}>
            {editions.dimensions.map(dimension => <nav {...dimension.attrs}>
              <span>{dimension.label}</span>
              <ul>{dimension.choices.map(choice => <li><EditionPart part={choice} /></li>)}</ul>
            </nav>)}
            {editions.list && <details {...editions.list.attrs}>
              <summary>{editions.list.summary}</summary>
              <nav aria-label={editions.list.summary}><ul>{editions.list.items.map(item => <li><EditionPart part={item} /></li>)}</ul></nav>
            </details>}
          </div> : null}
          {document.sections.map(section =>
            <section id={section.id} aria-labelledby={section.title ? `${section.id}-heading` : undefined}>
              {section.title && <h2 id={`${section.id}-heading`}>{section.title}</h2>}
              {section.artifacts.map((artifact, index) => <>
                <div class="prose" innerHTML={scrollableTables(highlightHtml(artifact.html.replace(/<details name="user-content-docs-disclosure-(\d+)"/g, (_, group) => `<details name="docs-disclosure-${section.id}-${index}-${group}"`), renderMath, assets.theme?.code), labels.table)}></div>
                {artifact.example && <div class="example" data-docs-example={artifact.example.source} data-docs-example-name={artifact.example.id}
                  data-docs-controls={artifact.example.controls ? JSON.stringify(artifact.example.controls) : undefined}></div>}
              </>)}
            </section>)}
          {(navigation.previous || navigation.next) && <Pagination {...region}><nav class="pager" aria-label={labels.pagination}>
            {navigation.previous && <a rel="prev" href={navigation.previous.route}><span>{labels.previousPage}</span>{navigation.previous.title}</a>}
            {navigation.next && <a rel="next" href={navigation.next.route}><span>{labels.nextPage}</span>{navigation.next.title}</a>}
          </nav></Pagination>}
        </main>
        {!home && <Outline {...region}><aside class="outline" data-slot="docs-outline">
          <nav aria-label={labels.onThisPage}>
            {outline.length > 0 && <p>{labels.onThisPage}</p>}
            {outline.map(item => <a href={`#${item.anchor}`} data-level={item.level}>{item.text}</a>)}
          </nav>
          <a class="download" href={`/content${document.route}index.md`}>{labels.readAsMarkdown}</a>
          {edit && <a class="edit" href={edit}>{labels.editPage}</a>}
        </aside></Outline>}
      </div>
      {/* What agents read: the site's guide, its manifest, and this page as Markdown. */}
      <Footer {...region}><footer class="site-footer" data-slot="docs-footer">
        <span>{labels.forAgents}</span>
        <a href="/llms.txt">llms.txt</a>
        <a href="/manifest.json">manifest.json</a>
        <a href={`/content${document.route}index.md`}>{labels.pageAsMarkdown}</a>
        <div class="appearance" data-docs-appearance hidden />
      </footer></Footer>
    </body>
  </html>)
  return "<!doctype html>\n" + page
}
