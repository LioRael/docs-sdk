import { defineTheme, type DocsLayoutProps } from "@docs-sdk-dev/solid/theme"
import "./archive.css"

function Archive(props: DocsLayoutProps) {
  const nearby = () => {
    const pages =
      props.navigation.groups.find((group) => group.items.some((item) => item.current))?.items ?? []
    const current = pages.findIndex((item) => item.current)
    const start = Math.max(0, Math.min(current - 1, pages.length - 4))
    return pages.slice(start, start + 4)
  }
  const chinese = () => /^zh\b/i.test(props.locale)
  return (
    <div class="reading-archive">
      <div class="archive-mast">
        {props.regions.header()}
        {props.regions.search()}
      </div>
      <div class="archive-drawer">
        <nav class="archive-folders" aria-label={chinese() ? "相邻文档" : "Nearby documents"}>
          {nearby().map((page) => (
            <a href={page.route} aria-current={page.current ? "page" : undefined}>
              {page.title}
            </a>
          ))}
        </nav>
        <details class="archive-directory">
          <summary>{chinese() ? "目录" : "Directory"}</summary>
          {props.regions.navigation()}
        </details>
      </div>
      <div class="archive-paper">
        <details class="archive-index">
          <summary>{chinese() ? "本页目录" : "On this page"}</summary>
          {props.regions.outline()}
        </details>
        <div class="archive-copy">{props.regions.article()}</div>
      </div>
      {props.regions.footer()}
    </div>
  )
}

export default defineTheme({ Layout: Archive, EmbeddedLayout: Archive })
