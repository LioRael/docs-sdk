# @docs-sdk-dev/site/adapter

## Exports

Import from `@docs-sdk-dev/site/adapter`. Inspect the installed entry’s TypeScript declarations for full signatures.

### CodePresentation

### DocsLayoutProps

### SearchFilterOptions

What the search box can narrow results by, stored in the static index's manifest: the site's top-level sections in
navigation order (when there are two or more), labels for those whose navigation label is not the default one for
their scope, and every tag pages declare. Absent when there is nothing to narrow by.

### SitePageRenderInput

Inputs available to a project-owned complete Site HTML renderer.

### SiteRenderTheme

### SiteSearchRecord

A search record as the site indexes it: the page's `tags` frontmatter, when it declares any, narrows results.

### SiteSsrInput

### SiteTheme

### ThemeRegionProps

### buildSite

Build the Solid renderer and client bundle into `stage`. With `cache`, a previous build is reused when the toolchain
revision, this adapter, the declared examples and every bundled source module are unchanged; any edit to a bundled
file is a miss. The stylesheet is written after reuse, so it never affects the cache.

### openSiteSsr

Load a trusted server build once, then render any published route through its complete Site shell.

### searchFields

The fields the site's search reads, and the weight each counts for, shared by the index and the search box.

### searchFiles

The site's search index for a set of search records, as Lenso Docs builds it: ZBSearch's static shards, so the search
box fetches only the dictionary and the shards a query needs instead of the whole index. Records keep only what a
result shows; agents read the full index (search.json) instead.
