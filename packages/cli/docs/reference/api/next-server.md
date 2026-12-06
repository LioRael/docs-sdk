# Next.js App Router

## Exports

Import from `@docs-sdk-dev/next/server`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocsDevRefresh

Refresh open pages in place after `devNext` rebuilds the publication. Render it once in the root layout. It renders
nothing in production or outside `devNext`, and production builds leave its client code out.

### DocsMetadata

Render JSON-LD and social fields that require exact output from an App Router page.

### DocsPublication

### NativeViews

### createDocs

### openAccessPublication

```typescript
export declare function openAccessPublication(file: string, access: AccessDefinition, nativeViews?: NativeViews): (request: Request, publicRevision: string) => Promise<DocsPublication>;
```

### openPublication

### publicPublication

Reuse only an application-designated public release. Request-authorized loaders can open an independent publication.

```typescript
/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export declare function publicPublication(file: string, nativeViews?: NativeViews): () => Promise<DocsPublication>;
```

### toNextMetadata
