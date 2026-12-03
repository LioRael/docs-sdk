# @docs-sdk-dev/next/client

## Exports

Import from `@docs-sdk-dev/next/client`. Inspect the installed entry’s TypeScript declarations for full signatures.

### IslandNavigationLink

A native App Router link that can warm the next page's public resource graph after intent.

### PersistenceProvider

```typescript
export declare function PersistenceProvider({ adapters, migrations, onError, children, }: PersistenceRegistration & {
    children: ReactNode;
}): import("react").FunctionComponentElement<import("react").ProviderProps<PersistenceRegistration | undefined>>;
```
