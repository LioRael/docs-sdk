# @docs-sdk-dev/web/context-bridge

## Exports

Import from `@docs-sdk-dev/web/context-bridge`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ContextDimensionBindings

### ContextSnapshot

```typescript
export interface ContextSnapshot {
    values: NonNullable<StoreOptions["values"]>;
    requested: NonNullable<StoreOptions["requested"]>;
    persisted?: Context;
    persistence?: PersistenceSnapshot;
}
```

### DocsRequestPreferences

### IslandContext

### contextChoice

### contextDimensionBindings

### contextParameter

### createBrowserContextBridge

Attach after hydration. Popstate updates requests, while only an explicit selection updates the URL.

```typescript
/** Attach after hydration. Popstate updates requests, while only an explicit selection updates the URL. */
export declare function createBrowserContextBridge(contract: PublishedContext, input: ContextInputs & {
    signal: AbortSignal;
    window?: Window;
    snapshot?: ContextSnapshot;
    urlSync?: boolean;
    defer?: boolean;
    onSelect?: (id: string, value: Parameters<NonNullable<StoreOptions["onSelect"]>>[1]) => false | void;
}): {
    root: import("@docs-sdk-dev/reader").ContextScope;
    bridge: IslandContext;
    activate: () => void;
    sync: () => void;
    request: () => Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
};
```

### createContextBridge

### createContextSnapshot

Resolve a request once, and serialize only this publication's visible Context keys.

### createPageContextPresenter

```typescript
export declare function createPageContextPresenter(manifest: Manifest, base?: string): (identity: Identity, contract: PublishedContext | undefined, { request, preferences, restricted, }?: {
    request?: Request;
    preferences?: DocsRequestPreferences;
    restricted?: boolean;
}) => Promise<undefined | {
    context: PublishedContext;
    contextSnapshot: ContextSnapshot | undefined;
    contextBindings: Readonly<Record<string, import("@docs-sdk-dev/reader").ContextPersistenceBinding>>;
    contextUrlKeys: string[];
    personalized: boolean;
    persistence: undefined | {
        projectId: string;
        namespace: string | undefined;
        account: string | undefined;
    };
}>;
```

### createRequestContextSnapshot

```typescript
export declare function createRequestContextSnapshot(contract: PublishedContext, input: Omit<ContextInputs, "persistence"> & RequestPersistence & {
    cookie?: string;
    signal?: AbortSignal;
}): Promise<ContextSnapshot>;
```

### observeBoundCase

### readingContextSurface

### variantContextKeys
