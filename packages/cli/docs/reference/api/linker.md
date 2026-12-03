# Dependency resolution

## Exports

Import from `@docs-sdk-dev/linker`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocumentationGap

### ImportGap

### ImportReceipt

### IntegrationLock

### IntegrationRecipe

### IntegrationResult

### LinkOptions

### LinkedImports

### compareIntegrationLocks

Compare the JSON round-tripped lock by content, independent of object key order.

```typescript
/** Compare the JSON round-tripped lock by content, independent of object key order. */
export declare function compareIntegrationLocks(before: IntegrationLock, after: IntegrationLock): {
    changed: {
        before: Pin;
        after: Pin | undefined;
    }[];
    added: Pin[];
    contextChanged: boolean;
    recipeChanged: boolean;
};
```

### resolveIntegration

Resolve only the supplied providers. The caller owns discovery, authorization and persistence.

```typescript
/** Resolve only the supplied providers. The caller owns discovery, authorization and persistence. */
export declare function resolveIntegration(fromDirectory: string, intent: string, options: LinkOptions): Promise<IntegrationResult>;
```

### resolveModuleImports

Link named imports from each importing software installation. Nothing in a publication runs as code.

```typescript
/** Link named imports from each importing software installation. Nothing in a publication runs as code. */
export declare function resolveModuleImports(root: InstalledModule, options?: ImportOptions): Promise<LinkedImports>;
```
