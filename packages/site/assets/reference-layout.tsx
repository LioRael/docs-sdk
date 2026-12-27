import type { DocsLayoutProps } from "@docs-sdk-dev/solid/theme"
import { referenceModel, type ReferenceEntry } from "./reference-model.ts"

export function referenceLayout(sidebar: boolean, entry: ReferenceEntry) {
  return (props: DocsLayoutProps) => {
    const model = referenceModel(props, sidebar, entry)
    return (
      <div data-docs-reference="">
        {props.regions.header()}
        <div data-docs-layout="" data-reference-grid="">
          {model.sidebar && (
            <details open data-reference-nav="">
              <summary>{model.navigation}</summary>
              <div>{props.regions.navigation()}</div>
            </details>
          )}
          {model.rows.length > 0 && (
            <details open data-reference-index="">
              <summary>{model.index}</summary>
              <div>
                <div data-reference-title="">{model.title}</div>
                <label data-reference-filter="" hidden>
                  <input type="search" aria-label={model.filter} placeholder={model.filter} />
                  <span>{model.rows.length}</span>
                </label>
                <nav data-slot="docs-outline" aria-label={model.index}>
                  <div data-docs-toc="">
                    {model.rows.map((row) => (
                      <a
                        href={row.href}
                        data-reference-depth={row.level}
                        hidden={row.hidden}
                        title={row.text}
                      >
                        <span>{row.label}</span>
                        {row.detail && <small>{row.detail}</small>}
                      </a>
                    ))}
                  </div>
                  <p data-reference-empty={model.empty} role="status"></p>
                </nav>
              </div>
            </details>
          )}
          {props.regions.article()}
        </div>
      </div>
    )
  }
}
