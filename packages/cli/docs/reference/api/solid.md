# Solid runtime

## Exports

Import from `@docs-sdk-dev/solid`.

### createDocsRuntime

```typescript
export declare function createDocsRuntime<R>(options: ReaderRuntimeOptions<R> & {
    registry: R;
}): DocsRuntime & {
    registry: R;
    facts: Required<Pick<RuntimeReader, "resolve">>;
};
export declare function createDocsRuntime<R = undefined>(options: ReaderRuntimeOptions<R>): DocsRuntime & {
    registry: R | undefined;
    facts: Required<Pick<RuntimeReader, "resolve">>;
};
export declare function createDocsRuntime(manifest: Manifest, readText: (path: string) => Promise<string>, navigation?: NavigationOptions): DocsRuntime;
```

### DocsRuntime

```typescript
export interface DocsRuntime {
    reader: ReturnType<typeof createReader>;
    search(text: string, options?: RuntimeSearchOptions): Promise<SearchResult[]>;
    present: ReturnType<typeof createDocumentPresenter>;
}
```

### createDocumentPresenter

```typescript
export declare function createDocumentPresenter(documents: readonly NavigableDocument[], options?: NavigationOptions, outline?: Manifest["outlineView"]): (document: Parameters<typeof documentParts>[0]) => {
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
};
```

### DocsProvider

```typescript
export declare const DocsProvider: import("solid-js").Context<DocsRuntime>;
```
