import { defineTheme, type DocsLayoutProps } from "@docs-sdk-dev/solid/theme"
import "./scrub.css"

function Scrub(props: DocsLayoutProps) {
  const chinese = () => /^zh\b/i.test(props.locale)
  return (
    <div class="reading-scrub">
      <div class="scrub-mast">
        {props.regions.header()}
        {props.regions.search()}
      </div>
      <details class="scrub-directory">
        <summary>{chinese() ? "文档目录" : "Documents"}</summary>
        {props.regions.navigation()}
      </details>
      <div class="scrub-manuscript">{props.regions.article()}</div>
      <div class="scrub-console">
        <div class="scrub-chapters">{props.regions.outline()}</div>
        <div class="scrub-control" data-label={chinese() ? "选择章节" : "Select chapter"} hidden />
      </div>
      {props.regions.footer()}
    </div>
  )
}

export default defineTheme({ Layout: Scrub, EmbeddedLayout: Scrub })
