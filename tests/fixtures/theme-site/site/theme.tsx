import "./article.css"
import type { SiteTheme } from "@docs-sdk-dev/solid"

export default {
  ArticleHeader: props => <header data-locale={props.locale} aria-label={props.siteTitle}>{props.children}</header>,
} satisfies SiteTheme
