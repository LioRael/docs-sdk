# Portable Reader

## Exports

Import from `@docs-sdk-dev/reader`.

### openDocs

```typescript
type OpenDocsResult = ReturnType<typeof import("@docs-sdk-dev/reader").openDocs>
export declare function openDocs({ revision, host, packages }: {
    revision: string;
    host: PublicationHost;
    packages?: readonly OpenDocumentModule[];
}): OpenDocsResult
```

### createReader

```typescript
type CreateReaderResult = ReturnType<typeof import("@docs-sdk-dev/reader").createReader>
export declare function createReader(manifest: Manifest, readText: (path: string) => Promise<string>, legacyHeadings?: LegacyHeadingRanges): CreateReaderResult
```

### doc

```typescript
export declare function doc(path: string, options?: {
    section?: string;
}): {
    section?: string;
    scope: string;
    id: string;
};
```

### packageDoc

A public export of a host-selected documentation module.

```typescript
/** A public export of a host-selected documentation module. */
export declare function packageDoc(name: string, exported: string): {
    package: string;
    export: string;
};
```

### semanticOutline

Ordered anchor model shared by published and compiled documents. Filtering does not alter anchor identities.

```typescript
/** Ordered anchor model shared by published and compiled documents. Filtering does not alter anchor identities. */
export declare function semanticOutline(document: OutlineDocument, view?: OutlineView): OutlineEntry[];
```

### defineOutline

```typescript
export declare function defineOutline(view?: OutlineView): OutlineView;
```
