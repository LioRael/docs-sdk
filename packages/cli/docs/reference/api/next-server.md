# Next.js App Router

## Exports

Import from `@docs-sdk-dev/next/server`.

### createDocs

```typescript
type CreateDocsResult = ReturnType<typeof import("@docs-sdk-dev/next/server").createDocs>
export declare function createDocs(settings: {
    publicPublication(): Awaitable<DocsPublication>;
    /** Open a filtered publication for a verified host request and the current public revision. */
    accessPublication?(request: Request, publicRevision: string): Awaitable<DocsPublication>;
    /** Authorize the current request and return a publication containing only the pages the caller can see. */
    authorizePrivate?(): Awaitable<DocsPublication | null>;
    basePath?: string;
}): CreateDocsResult
```

### publicPublication

Reuse only an application-designated public release. Request-authorized loaders can open an independent publication.

```typescript
/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export declare function publicPublication(file: string, nativeViews?: NativeViews): () => Promise<DocsPublication>;
```

### openAccessPublication

```typescript
export declare function openAccessPublication(file: string, access: AccessDefinition, nativeViews?: NativeViews): (request: Request, publicRevision: string) => Promise<DocsPublication>;
```
