# 上下文与绑定

## 导出 [#exports]

从 `@docs-sdk-dev/core/context` 导入。完整签名见已安装入口的 TypeScript 声明。

### CallbackRead

### ContentCallbackHost

### ContextController

### ContextDeclaration

### ContextDefinition

### ContextKey

### ContextPersistenceBinding

### ContextRead

### ContextScope

### ContextScopeIdentity

### ContextScopeOptions

### ContextStorage

### ContextStoreOptions

### DerivedContextKey

### PersistenceAdapter

```typescript
export interface PersistenceAdapter<Id extends string = string> {
    id: Id;
    read(key: string, context: PersistenceAdapterContext): Awaitable<string | undefined>;
    write(key: string, record: string, context: PersistenceAdapterContext): Awaitable<void>;
    remove(key: string, context: PersistenceAdapterContext): Awaitable<void>;
    subscribe?(key: string, invalidate: () => void): () => void;
    readLegacy?(key: PersistenceLegacyKey, context: PersistenceAdapterContext): Awaitable<string | undefined>;
    removeLegacy?(key: PersistenceLegacyKey, context: PersistenceAdapterContext): Awaitable<void>;
}
```

### PersistenceAdapterContext

### PersistenceAdapterId

### PersistenceDiagnostic

### PersistenceLegacyKey

### PersistenceMigration

### PersistenceOptions

```typescript
export interface PersistenceOptions<Migration = string> {
    adapter: PersistenceAdapterId;
    sync?: boolean;
    version?: number;
    migrate?: Migration;
    /** Time to live in milliseconds, measured from the last explicit selection. */
    expiration?: number;
}
```

### PersistencePolicy

### PersistenceRuntime

### PersistenceRuntimeOptions

### PersistenceSnapshot

首次服务端和客户端渲染使用的已序列化且经过验证的偏好记录。

### ProjectContext

### PublishedContext

Site 宿主为受信任、直接操作 DOM 的内容显式发布的可序列化契约。

### PublishedPersistencePolicy

### contextBinding

共用的 Svelte 可读和 React 外部 store 绑定。所有写入由原始控制器验证。

```typescript
/** Shared Svelte-readable and React external-store binding. The originating controller enforces all writes. */
export declare function contextBinding<T extends Json>(controller: ContextController, key: Key<T>): {
    getSnapshot: () => T;
    subscribe(listener: (value: T) => void): () => void;
    set(value: T): void;
    reset(): void;
};
```

### createContextStore

### createPersistenceRuntime

```typescript
export declare function createPersistenceRuntime(options: PersistenceRuntimeOptions): {
    batch: (work: () => void) => void;
    bind(binding: Binding): PersistenceSlot;
    restore(): Promise<void>;
    snapshot(): PersistenceSnapshot;
    dispose(): void;
};
```

### defineContext

```typescript
export declare function defineContext(declaration: ContextDeclaration): ProjectContext;
export declare function defineContext<const Policy extends ReadingPreferences>(policy: Policy): Policy;
```

### defineContextKey

```typescript
export declare function defineContextKey<const T extends Json>(definition: PortableContextKey<T> & {
    values: readonly T[];
}): PortableContextKey<T>;
export declare function defineContextKey<const T extends Json>(definition: ContextKey<T> & {
    values: readonly T[];
}): ContextKey<T>;
export declare function defineContextKey<T extends Json>(definition: PortableContextKey<T>): PortableContextKey<Widen<T>>;
export declare function defineContextKey<T extends Json>(definition: ContextKey<T>): ContextKey<Widen<T>>;
```

### defineDerivedContext

```typescript
export declare function defineDerivedContext<T extends Json>(definition: DerivedContextKey<T>): DerivedContextKey<T>;
```

### definePersistenceAdapter

```typescript
export declare function definePersistenceAdapter<const Id extends string>(adapter: PersistenceAdapter<Id>): PersistenceAdapter<Id>;
```

### dynamicContent
