# Web 持久化适配器

## 导出 [#exports]

从 `@docs-sdk-dev/web/persistence` 导入。完整签名见已安装入口的 TypeScript 声明。

### BrowserPersistenceOptions

### CookiePersistenceOptions

### createBrowserPersistence

每个已挂载宿主与当前账户创建一份浏览器偏好运行时。

```typescript
/** Create one browser preference runtime per mounted host and active account. */
export declare function createBrowserPersistence(options: BrowserPersistenceOptions): {
    batch: (work: () => void) => void;
    bind(binding: Omit<import("@docs-sdk-dev/core/context").ContextPersistenceBinding, "policy"> & {
        policy?: import("@docs-sdk-dev/core/context").PersistencePolicy;
        validate(value: import("@docs-sdk-dev/reader/content-schema").JsonValue): import("@docs-sdk-dev/reader/content-schema").JsonValue;
    }): import("@docs-sdk-dev/reader").PersistenceSlot;
    restore(): Promise<void>;
    snapshot(): import("@docs-sdk-dev/core/context").PersistenceSnapshot;
    dispose(): void;
};
```

### createCookiePersistenceAdapter

```typescript
export declare function createCookiePersistenceAdapter(options: CookiePersistenceOptions): import("@docs-sdk-dev/core/context").PersistenceAdapter<"cookie">;
```
