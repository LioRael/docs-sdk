import type { DocsLayoutProps } from "@docs-sdk-dev/solid/theme"
import { referenceModel, type ReferenceEntry, type ReferenceConfig } from "./reference-model.ts"

export function referenceLayout(
  sidebar: boolean,
  entry: ReferenceEntry,
  configure: ReferenceConfig,
  switcher: () => import("@solidjs/web").JSX.Element,
  islands: boolean,
) {
  return (props: DocsLayoutProps) => {
    const m = referenceModel(props, sidebar, entry, configure)

    const metadata = () => (
      <>
        {m.caption && (
          <a data-reference-caption="" href={m.home}>
            {m.caption}
          </a>
        )}
        {m.version && <span data-reference-version="">{m.version}</span>}
      </>
    )
    const actions = () => (
      <>
        {m.links?.length ? (
          <nav data-reference-shortcuts={m.shortcuts ? "" : undefined}>
            {m.links.map((link) => (
              <a href={link.href} aria-current={m.route === link.href ? "page" : undefined}>
                {link.label}
              </a>
            ))}
          </nav>
        ) : null}
        {m.repository && (
          <a data-reference-repo="" href={m.repository.href}>
            {m.repository.label} ↗
          </a>
        )}
      </>
    )
    return (
      <div
        data-reference-search-index={m.searchIndex && JSON.stringify(m.searchIndex)}
        data-reference-search-label={m.searchIndex && m.search}
        data-docs-reference=""
        data-reference-kind={m.kind}
        data-reference-keywords={m.keywords?.join(" ")}
      >
        {m.custom ? (
          <header class={islands ? "bar" : undefined} data-reference-header="">
            <a data-reference-brand="" href={m.home}>
              {m.logo && <img src={m.logo} width="23" height="26" alt="" />}
              {m.brand}
            </a>
            {switcher()}
            {metadata()}
            {props.regions.search()}
            {actions()}
          </header>
        ) : (
          props.regions.header()
        )}
        <div class={islands ? "layout" : undefined} data-docs-layout="" data-reference-grid="">
          {m.sidebar && (
            <details open data-reference-nav="">
              <summary aria-label={m.navigation}>{m.moduleTitle}</summary>
              <div>
                {m.modules ? (
                  <nav aria-label={m.navigation}>
                    {m.groups.map((group) => (
                      <section>
                        <h2>{group.label}</h2>
                        {group.items.map((item) => (
                          <a
                            href={item.href}
                            aria-current={m.route === item.href ? "page" : undefined}
                          >
                            <span>{item.label}</span>
                            {item.count !== undefined && <small>{item.count}</small>}
                          </a>
                        ))}
                      </section>
                    ))}
                  </nav>
                ) : (
                  props.regions.navigation()
                )}
              </div>
            </details>
          )}
          {m.rows.length > 0 && (
            <details open data-reference-index="">
              <summary>{m.index}</summary>
              <div>
                <div data-reference-context="">
                  <div data-reference-title="">{m.title}</div>
                  {m.description && <p>{m.description}</p>}
                  {(!m.guide || m.rows.length > 5) && (
                    <label data-reference-filter="" hidden>
                      <input type="search" aria-label={m.filter} placeholder={m.filter} />
                      <span>{m.rows.length}</span>
                    </label>
                  )}
                </div>
                <nav data-slot="docs-outline" aria-label={m.index}>
                  <div data-docs-toc="">
                    {m.rows.map((row) => (
                      <a
                        href={row.href}
                        data-reference-depth={row.level}
                        data-reference-tone={row.tone}
                        hidden={row.hidden}
                        title={row.text}
                      >
                        <span>{row.label}</span>
                        {row.detail && <small>{row.detail}</small>}
                      </a>
                    ))}
                  </div>
                  <p data-reference-empty={m.empty} role="status"></p>
                </nav>
              </div>
            </details>
          )}
          {m.kind ? (
            <main id="main" tabindex="-1" data-reference-reader="">
              <article>
                {m.guide && <h1>{m.pageTitle}</h1>}
                {props.regions.content()}
              </article>
            </main>
          ) : (
            props.regions.article()
          )}
        </div>
      </div>
    )
  }
}
