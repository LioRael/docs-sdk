import type { OneDocsPage } from "./server.js"

declare const docsLoaderData: unique symbol

/**
 * The type a documentation loader returns. One's `useLoader` rewrites every nested loader type, which the compiled
 * document is too deep for, so the page stays opaque until `docsPage` reads it.
 */
export interface DocsLoaderData {
  readonly [docsLoaderData]: true
}

/** Read the page and head entries that `loadPage` or `loadPageForRequest` returned. */
export function docsPage(data: DocsLoaderData): OneDocsPage {
  return data as unknown as OneDocsPage
}
