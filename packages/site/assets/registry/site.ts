import type { SitePageRenderInput } from "@docs-sdk-dev/site/adapter"

/** Return the complete HTML for this route. The authored document and its navigation belong to the publication. */
export default function renderSitePage(page: SitePageRenderInput): string {
  return page.renderDefault()
}
