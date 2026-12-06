# @docs-sdk-dev/web/runtime

## Exports

Import from `@docs-sdk-dev/web/runtime`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocsRouter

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

### LoadOptions

### PageModel

A serializable descriptor. Opening a page never reads an artifact.

```typescript
/** A serializable descriptor. Opening a page never reads an artifact. */
export interface PageModel {
    document: PageEntry;
    revision: string;
    context: Context;
    reading: {
        requested: Context;
        persisted?: Context;
        effective: Context;
        resolved: Context;
        locked?: Context;
        fallback?: Context;
    };
    access: RuntimeVisibility;
    metadata?: ResolvedMetadata;
    capabilities: {
        markdown: true;
        sections: boolean;
        outline: boolean;
        compiled: boolean;
        native: "inspect" | "unavailable";
        semantic: boolean;
        resources: boolean;
    };
}
```

### PageReadOptions

### PageRequest

```typescript
export interface PageRequest {
    identity: Identity | string;
    context?: Context;
    fallback?: Context;
    persisted?: Context;
    locked?: Context;
    match?: "edition" | "exact";
}
```

### PageResolution

```typescript
export type PageResolution = (ResolvedDocument & {
    status: "fallback";
}) | DocumentState | {
    status: "denied";
};
```

### ReaderRuntimeOptions

```typescript
export interface ReaderRuntimeOptions<R = undefined> {
    reader: RuntimeReader;
    registry?: R;
    navigation?: NavigationOptions;
    search?: RuntimeReader["search"];
    context?: Context;
    signal?: AbortSignal;
    visibility?: RuntimeVisibility;
    router?: DocsRouter;
    events?: RuntimeEvents;
}
```

### ResolvedDocument

### RuntimeEvents

### RuntimeReader

A revision-pinned Reader or an explicit adapter for an already authorized view.

### RuntimeResource

### RuntimeSearchOptions

### RuntimeVisibility

### createDocsRuntime

```typescript
export declare function createDocsRuntime<T extends ReaderRuntimeOptions<unknown>>(options: T): DocsRuntime<T["registry"]>;
```

### createDocumentPresenter

```typescript
export declare function createDocumentPresenter(documents: readonly NavigableDocument[], options?: NavigationOptions, outline?: Manifest["outlineView"]): (document: Parameters<typeof documentParts>[0], requested?: Context) => {
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
};
```

### createPublishedDocumentPresenter

```typescript
export declare function createPublishedDocumentPresenter(manifest: Manifest, options?: NavigationOptions): (document: Parameters<ReturnType<typeof createDocumentPresenter>>[0], requested?: Context) => {
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
    locale: string;
};
```

### prepareRequestPage

Apply the same request preferences to Reader projections and the rendered Context.

### readAgentContext

Project an already selected page for an agent, using the same Reader and request scope.

### resolveDocument

Strict resolution for document primitives supplied with an exact identity.
