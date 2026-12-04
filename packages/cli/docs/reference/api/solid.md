# Solid runtime

## Exports

Import from `@docs-sdk-dev/solid`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Content

### DocsProvider

```typescript
export declare function DocsProvider(props: {
    runtime: DocsRuntime;
    children: JSX.Element;
}): import("solid-js").Element;
```

### DocsRuntime

```typescript
export interface DocsRuntime<R = unknown> {
    manifest: Manifest;
    reader: NonNullable<RuntimeReader["reader"]>;
    signal: AbortSignal;
    readonly router?: DocsRouter;
    registry: R;
    facts: {
        resolve(id: string, context?: Context): Promise<Resolution<EntityVariant>>;
    };
    search(text: string, options?: RuntimeSearchOptions): Promise<SearchResult[]>;
    present: ReturnType<typeof createDocumentPresenter>;
    resolvePage(request: PageRequest & {
        match: "exact";
    }): DocumentState;
    resolvePage(request: PageRequest): Exclude<PageResolution, {
        status: "denied";
    }>;
    prefetch(request: PageRequest, options?: {
        signal?: AbortSignal;
        section?: string;
        resources?: readonly string[];
        format?: "compiled" | "markdown";
    }): Promise<PageResolution["status"]>;
    dispose(): void;
}
```

### DocumentState

### NativeContent

### NativeContentProps

### NativePageProps

### ReaderRuntimeOptions

### RuntimeReader

A revision-pinned Reader or an explicit adapter for an already authorized view.

### RuntimeSearchOptions

### useDocsRuntime

### useDocsSearch

### useDocument

### useNativePage
