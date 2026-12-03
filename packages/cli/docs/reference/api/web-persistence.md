# Web persistence adapters

## Exports

Import from `@docs-sdk-dev/web/persistence`. Inspect the installed entry’s TypeScript declarations for full signatures.

### BrowserPersistenceOptions

### CookiePersistenceOptions

### createBrowserPersistence

Create one browser preference runtime per mounted host and active account.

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
