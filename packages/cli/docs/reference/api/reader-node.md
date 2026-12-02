# Installed documentation

## Exports

Import from `@docs-sdk-dev/reader/node`.

### openPackageDocs

Resolve documentation relative to an importing module, including nested installs.

```typescript
type OpenPackageDocsResult = ReturnType<typeof import("@docs-sdk-dev/reader/node").openPackageDocs>
export declare function openPackageDocs(name: string, { from, ...options }: DiscoveryOptions & {
    from: URL | string;
}): OpenPackageDocsResult
```

### findInstalledPackage

Resolve physical node_modules installs (including workspace symlinks) from the actual importing directory.

```typescript
/** Resolve physical node_modules installs (including workspace symlinks) from the actual importing directory. */
export declare function findInstalledPackage(fromDirectory: string, name: string, options?: {
    projectRoot?: string;
}): Promise<Location | undefined>;
```

### createDocumentationResolver

A single operation sees each installed package declaration and opened publication exactly once.

```typescript
type CreateDocumentationResolverResult = ReturnType<typeof import("@docs-sdk-dev/reader/node").createDocumentationResolver>
export declare function createDocumentationResolver(fromDirectory: string, options?: DiscoveryOptions): CreateDocumentationResolverResult
```
