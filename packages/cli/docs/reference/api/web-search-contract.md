# @docs-sdk-dev/web/search-contract

## Exports

Import from `@docs-sdk-dev/web/search-contract`. Inspect the installed entry’s TypeScript declarations for full signatures.

### SearchFilterOptions

What the search box can narrow results by, stored in the static index's manifest: the site's top-level sections in
navigation order (when there are two or more), labels for those whose navigation label is not the default one for
their scope, and every tag pages declare. Absent when there is nothing to narrow by.

### SiteSearchRecord

A search record as the site indexes it: the page's `tags` frontmatter, when it declares any, narrows results.

### searchFields

The fields the site's search reads, and the weight each counts for, shared by the index and the search box.

### searchShortcut
