import { renderToString, type JSX } from "@solidjs/web"
import type { Document, EditionPolicy } from "@docs-sdk-dev/core"
import { createNavigation, editSource, localeAlternates, localizedTitles, pageOutline, type LocalizedText, type NavigationItem, type NavigationNode } from "@docs-sdk-dev/core/reader"
import { highlightHtml } from "./highlight.ts"
import { clientLabelKeys, fill, labelsFor, type Labels } from "./labels.ts"

// One grouping per document list, reused for every page of the build.
// One navigation per page locale, since section titles may differ by language.
const navigations = new WeakMap<readonly Document[], Map<string, ReturnType<typeof createNavigation>>>()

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
/** A dimension's name in the interface: version and locale are translated; others read as their name, capitalized. */
const dimensionName = (dimension: string, labels: Labels) => dimension === "version" ? labels.editionVersion
  : dimension === "locale" ? labels.editionLocale : dimension.charAt(0).toUpperCase() + dimension.slice(1).replace(/[-_.]+/g, " ")
/** A value as readers know it: a language by its own name ("Français" for fr), anything else as written. */
const valueName = (dimension: string, value: string) => {
  if (dimension !== "locale") return value
  try {
    const name = new Intl.DisplayNames([value], { type: "language" }).of(value)
    return name && name !== value ? name.charAt(0).toLocaleUpperCase(value) + name.slice(1) : value
  } catch {
    return value
  }
}
/** An edition's dimensions in the project's order, version then locale by default. */
const editionDimensions = (dimensions: Record<string, string>, order: readonly string[] = ["version", "locale"]) => {
  const rank = (key: string) => { const index = order.indexOf(key); return index === -1 ? order.length : index }
  return Object.entries(dimensions).sort(([left], [right]) => rank(left) - rank(right) || (left < right ? -1 : 1))
}

const firstRoute = (node: NavigationNode): string | undefined => node.items[0]?.route ?? node.children.map(firstRoute).find(Boolean)

export function htmlPage(document: Document, documents: Document[], revision: string, assets: { script?: string; styles: string[] },
  site: { root?: string; title: string; labels?: Record<string, Record<string, unknown>>; search?: Record<string, string>; editUrl?: string; image?: string; sidebar?: "all" | "section"; titles?: Record<string, LocalizedText>; dimensions?: readonly string[]; editions?: EditionPolicy }) {
  const siteRoot = site.root
  const lang = document.identity.dimensions.locale ?? "en"
  const labels = labelsFor(lang, site.labels)
  const clientLabels = JSON.stringify(Object.fromEntries(clientLabelKeys.map(key => [key, labels[key]])))
  let byLocale = navigations.get(documents)
  if (!byLocale) navigations.set(documents, byLocale = new Map())
  const locale = document.identity.dimensions.locale ?? ""
  let navigator = byLocale.get(locale)
  if (!navigator) byLocale.set(locale, navigator = createNavigation(documents, {
    labels: localizedTitles(site.titles, document.identity.dimensions.locale, site.editions?.defaultLocale),
    dimensions: site.dimensions, editions: site.editions }))
  let alternates = alternatesOf.get(documents)
  if (!alternates && siteRoot) alternatesOf.set(documents, alternates = localeAlternates(documents))
  const navigation = navigator.for(document)
  // Every page carries its navigation, so listing every page on every page makes a site grow with its page count
  // squared. With sidebar "section", as in Lenso Docs, a page lists only its own section and path in full.
  const compact = site.sidebar === "section"
  const outline = pageOutline(document)
  const source = site.editUrl && editSource(document)
  const edit = source ? site.editUrl!.replaceAll("{path}", source.split("/").map(encodeURIComponent).join("/")) : undefined
  // The navigation label of the page's scope; pages outside the navigation, such as the 404 page, show none.
  const scope = navigation.groups.find(group => group.scope === document.identity.scope)?.label
  const links = (items: readonly NavigationItem[]) =>
    items.map(item => <a aria-current={item.current ? "page" : undefined} href={item.route}>{item.title}</a>)
  // As in Lenso Docs, a nested scope is a folder, open only on the current page's path, so deep trees stay short and
  // still open without JavaScript.
  const folder = (node: NavigationNode): JSX.Element => compact && !node.active
    // On a large site a folder off the current path is one link, like another section, rather than all its pages.
    ? <div class="nav-folder" data-collapsed><a href={firstRoute(node)}>{node.label}</a></div>
    : <details class="nav-folder" open={node.active || undefined}>
      <summary>{node.label}</summary>{links(node.items)}{node.children.map(folder)}
    </details>
  const groups = () => <div class="nav-groups">
    {navigation.sections.map(section => compact && !section.active
      // A large site lists only the current section's pages; another section is one link to its first page.
      ? <div class="nav-group" data-collapsed><p><a href={firstRoute(section)}>{section.label}</a></p></div>
      : <div class="nav-group">
        <p>{section.label}</p>
        {links(section.items)}{section.children.map(folder)}
      </div>)}
  </div>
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
      {assets.styles.map(style => <link rel="stylesheet" href={style} />)}
      {assets.script && <script type="module" src={assets.script}></script>}
    </head>
    <body data-docs-labels={clientLabels}>
      <a class="skip" href="#main">{labels.skipToContent}</a>
      <header class="bar">
        <a class="brand" href="/">{site.title}</a>
        <nav aria-label={labels.primaryNavigation}>
          {navigation.sections.map(section => <a aria-current={section.active ? "true" : undefined}
            href={firstRoute(section)}>{section.label}</a>)}
        </nav>
        <div class="search" data-docs-search data-docs-context={JSON.stringify(document.identity.dimensions)}
          data-docs-search-index={site.search?.[lang] ?? site.search?.all ?? "/search/all/"} hidden>
          <button type="button">{labels.search}</button>
        </div>
        <a class="manifest" href="/manifest.json">{labels.manifest}</a>
      </header>
      <div class="layout">
        <nav class="sidebar" aria-label={labels.documentationNavigation}>
          {/* As in Lenso Docs, the groups are written twice: open for wider screens, and inside a closed Menu for
              phones. CSS shows one of them, so phones start at the content with or without JavaScript. */}
          <div class="nav-desktop">{groups()}</div>
          <details class="nav-mobile">
            <summary>{labels.menu}</summary>
            {groups()}
          </details>
        </nav>
        <main id="main">
          {scope && <p class="scope">{scope}</p>}
          <h1>{document.title}</h1>
          {(navigation.switchers.length > 0 || navigation.editions.length > 0) && <div class="editions">
            {navigation.switchers.map(switcher => {
              const name = dimensionName(switcher.dimension, labels)
              return <nav class="edition-dimension" aria-label={name}>
                <span>{name}</span>
                <ul>{switcher.choices.map(choice => {
                  const text = valueName(switcher.dimension, choice.value)
                  // A missing translation that falls back says which language the link opens.
                  return <li>{choice.route
                    ? <a aria-current={choice.current ? "page" : undefined} href={choice.route} class={choice.via ? `edition-${choice.via}` : undefined}
                      hreflang={switcher.dimension === "locale" ? choice.fallback ?? choice.value : undefined}>
                      {choice.via === "fallback" ? fill(labels.editionFallback, { value: text, target: valueName("locale", choice.fallback!) }) : text}</a>
                    : <span class="edition-unavailable">{fill(labels.editionUnavailable, { value: text })}</span>}</li>
                })}</ul>
              </nav>
            })}
            {navigation.editions.length > 1 && <details class="edition-list">
              <summary>{labels.allEditions}</summary>
              <nav aria-label={labels.allEditions}><ul>{navigation.editions.map(edition =>
                <li><a aria-current={edition.current ? "page" : undefined} href={edition.route} hreflang={edition.dimensions.locale}>
                  {editionDimensions(edition.dimensions, site.dimensions).map(([key, value]) => `${dimensionName(key, labels)}: ${valueName(key, value)}`).join(" · ")}
                </a></li>)}</ul></nav>
            </details>}
          </div>}
          {document.sections.map(section =>
            <section id={section.id} aria-labelledby={section.title ? `${section.id}-heading` : undefined}>
              {section.title && <h2 id={`${section.id}-heading`}>{section.title}</h2>}
              {section.artifacts.map(artifact => <>
                <div class="prose" innerHTML={scrollableTables(highlightHtml(artifact.html), labels.table)}></div>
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
