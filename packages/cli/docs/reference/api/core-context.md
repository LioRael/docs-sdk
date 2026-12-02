# Context and bindings

## Exports

Import from `@docs-sdk-dev/core/context`.

### defineContext

```typescript
export declare function defineContext(declaration: ContextDeclaration): ProjectContext;
export declare function defineContext<const Policy extends ReadingPreferences>(policy: Policy): Policy;
```

### defineContextKey

```typescript
export declare function defineContextKey<const T extends Json>(definition: ContextKey<T> & {
    values: readonly T[];
}): ContextKey<T>;
export declare function defineContextKey<T extends Json>(definition: ContextKey<T>): ContextKey<Widen<T>>;
```

### defineDerivedContext

```typescript
export declare function defineDerivedContext<T extends Json>(definition: DerivedContextKey<T>): DerivedContextKey<T>;
```

### contextBinding

Shared Svelte-readable and React external-store binding. The originating controller enforces all writes.

```typescript
/** Shared Svelte-readable and React external-store binding. The originating controller enforces all writes. */
export declare function contextBinding<T extends Json>(controller: ContextController, key: Key<T>): {
    getSnapshot: () => T;
    subscribe(listener: (value: T) => void): () => void;
    set(value: T): void;
    reset(): void;
};
```
