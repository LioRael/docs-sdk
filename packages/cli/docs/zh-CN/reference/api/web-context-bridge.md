# @docs-sdk-dev/web/context-bridge

## 导出 [#exports]

从 `@docs-sdk-dev/web/context-bridge` 导入。完整签名见已安装入口的 TypeScript 声明。

### ContextDimensionBindings

### ContextSnapshot

```typescript
export interface ContextSnapshot {
    values: NonNullable<StoreOptions["values"]>;
    requested: NonNullable<StoreOptions["requested"]>;
    persistence?: PersistenceSnapshot;
}
```

### DocsRequestPreferences

### IslandContext

### contextChoice

### contextDimensionBindings

### contextParameter

### createBrowserContextBridge

水合后接入。Popstate 更新请求状态，只有显式选择才会更新 URL。

```typescript
/** Attach after hydration. Popstate updates requests, while only an explicit selection updates the URL. */
export declare function createBrowserContextBridge(contract: PublishedContext, input: ContextInputs & {
    signal: AbortSignal;
    window?: Window;
    snapshot?: ContextSnapshot;
    urlSync?: boolean;
    defer?: boolean;
    onSelect?: (id: string, value: Parameters<NonNullable<StoreOptions["onSelect"]>>[1]) => void | false;
}): {
    activate: () => void;
    sync: () => void;
    request: () => Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
    root: import("@docs-sdk-dev/reader").ContextScope;
    bridge: IslandContext;
};
```

### createContextBridge

### createContextSnapshot

每个请求只解析一次，仅序列化该发布物可见的 Context 键。

### createPageContextPresenter

```typescript
export declare function createPageContextPresenter(manifest: Manifest, base?: string): (identity: Identity, contract: PublishedContext | undefined, { request, preferences, restricted, }?: {
    request?: Request;
    preferences?: DocsRequestPreferences;
    restricted?: boolean;
}) => Promise<{
    context: PublishedContext;
    contextSnapshot: ContextSnapshot | undefined;
    contextBindings: Readonly<Record<string, import("@docs-sdk-dev/reader").ContextPersistenceBinding>>;
    contextUrlKeys: string[];
    personalized: boolean;
    persistence: {
        projectId: string;
        namespace: string | undefined;
        account: string | undefined;
        legacyBasePath: string;
        migrateLegacyContext: boolean;
    } | undefined;
} | undefined>;
```

### createRequestContextSnapshot

```typescript
export declare function createRequestContextSnapshot(contract: PublishedContext, input: Omit<ContextInputs, "persistence"> & RequestPersistence & {
    cookie?: string;
    signal?: AbortSignal;
}): Promise<ContextSnapshot>;
```

### observeBoundCase

### variantContextKeys
