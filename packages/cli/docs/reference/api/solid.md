# Solid runtime

## Exports

Import from `@docs-sdk-dev/solid`. Inspect the installed entry’s TypeScript declarations for full signatures.

### CodePresentation

### Content

### DocsLayoutProps

### DocsProvider

```typescript
export declare const DocsProvider: import("solid-js").Context<DocsRuntime>;
```

### DocsRuntime

```typescript
export interface DocsRuntime {
    reader: ReturnType<typeof createReader>;
    search(text: string, options?: RuntimeSearchOptions): Promise<SearchResult[]>;
    present: ReturnType<typeof createDocumentPresenter>;
}
```

### DocumentState

### NativeContent

### NativeContentProps

### NativePageProps

### ReaderRuntimeOptions

### RuntimeReader

A pinned Reader or an explicit adapter owned by the host.

### RuntimeSearchOptions

### SearchFilterOptions

What the search box can narrow results by, stored in the static index's manifest: the site's top-level sections in
navigation order (when there are two or more), labels for those whose navigation label is not the default one for
their scope, and every tag pages declare. Absent when there is nothing to narrow by.

### SiteRenderTheme

### SiteSearchRecord

A search record as the site indexes it: the page's `tags` frontmatter, when it declares any, narrows results.

### SiteTheme

### ThemeRegionProps

### buildSite

Build the Solid renderer and client bundle into `stage`. With `cache`, a previous build is reused when the toolchain
revision, this adapter, the declared examples and every bundled source module are unchanged; any edit to a bundled
file is a miss. The stylesheet is written after reuse, so it never affects the cache.

### createDocsRuntime

```typescript
export declare function createDocsRuntime<R>(options: ReaderRuntimeOptions<R> & {
    registry: R;
}): DocsRuntime & {
    registry: R;
    facts: RuntimeFacts;
};
export declare function createDocsRuntime<R = undefined>(options: ReaderRuntimeOptions<R>): DocsRuntime & {
    registry: R | undefined;
    facts: RuntimeFacts;
};
export declare function createDocsRuntime(manifest: Manifest, readText: (path: string) => Promise<string>, navigation?: NavigationOptions): DocsRuntime;
```

### createDocumentPresenter

```typescript
export declare function createDocumentPresenter(documents: readonly NavigableDocument[], options?: NavigationOptions, outline?: Manifest["outlineView"]): (document: Parameters<typeof documentParts>[0]) => {
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
};
```

### createPublishedDocumentPresenter

### searchFields

The fields the site's search reads, and the weight each counts for, shared by the index and the search box.

### searchFiles

The site's search index for a set of search records, as Lenso Docs builds it: ZBSearch's static shards, so the search
box fetches only the dictionary and the shards a query needs instead of the whole index. Records keep only what a
result shows; agents read the full index (search.json) instead.

### useDocsSearch

### useDocument

### useNativePage
