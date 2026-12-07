import "./article.css"
import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"

export default {
  renderers: {
    link: { variants: { anchor: props => <a href={props.node.href} data-manual-link={props.context.locale}>{props.children}</a> } },
    paragraph: props => props.renderDefault(),
    heading: { variants: { 3: props => <h3 id={props.node.anchor} data-manual-heading="">{props.children}</h3> } },
  },
  Sidebar: props => {
    const links = () => props.navigation.groups.flatMap(group => group.items.map(item =>
      <a href={item.route} aria-current={item.current ? "page" : undefined}>{item.title}</a>))
    return <nav class="sidebar" aria-label="Manual chapters">
      {props.dimensionControls?.("navigation.filters")}
      <div class="nav-desktop">{links()}</div>
      <details class="nav-mobile">
        <summary aria-label="Browse manual chapters" aria-describedby="chapter-hint"><span aria-hidden="true">☰</span> Chapters</summary>
        <p id="chapter-hint">Choose a chapter.</p>{links()}
        <details class="nav-folder"><summary>Help with <a href="/guide/start/#install">installation</a></summary>
          <a href="/guide/troubleshooting/">Troubleshoot installation</a>
        </details>
      </details>
    </nav>
  },
  ArticleHeader: props => <header data-locale={props.locale} aria-label={props.siteTitle}>{props.children}</header>,
} satisfies SolidDocsTheme
