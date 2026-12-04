# Metadata resolution

## Exports

Import from `@docs-sdk-dev/core/metadata`. Inspect the installed entry’s TypeScript declarations for full signatures.

### GeneratedImage

### GeneratedImageInput

### MetadataDiagnostic

### MetadataInput

```typescript
export interface MetadataInput {
    title?: null | string | {
        template?: string;
        default?: string;
        absolute?: string;
    };
    description?: null | string;
    canonical?: null | string;
    openGraph?: null | {
        title?: null | string;
        description?: null | string;
        siteName?: null | string;
        type?: "article" | "website";
        image?: OgImageInput;
    };
    twitter?: null | {
        card?: "summary" | "summary_large_image";
        title?: null | string;
        description?: null | string;
        image?: SocialImage | null | string;
        site?: null | string;
        creator?: null | string;
    };
    indexing?: boolean | null | {
        latestVersion?: boolean;
        include?: readonly MetadataSelector[];
        exclude?: readonly MetadataSelector[];
    };
    robots?: null | {
        follow?: boolean;
        archive?: boolean;
        disallow?: readonly string[];
        allow?: readonly string[];
    };
    jsonLd?: false | null | readonly JsonValue[];
}
```

### MetadataLayer

### MetadataSelector

### OgImageInput

### ResolvedMetadata

```typescript
export interface ResolvedMetadata {
    title: string;
    description?: string;
    canonical?: string;
    alternates: readonly {
        language: string;
        url: string;
    }[];
    robots: {
        index: boolean;
        follow: boolean;
        archive: boolean;
    };
    openGraph?: {
        title: string;
        description?: string;
        url?: string;
        siteName?: string;
        type: "article" | "website";
        locale?: string;
        alternateLocales?: readonly string[];
        image?: SocialImage;
    };
    twitter?: {
        card: "summary" | "summary_large_image";
        title: string;
        description?: string;
        site?: string;
        creator?: string;
        image?: SocialImage;
    };
    jsonLd?: readonly JsonValue[];
}
```

### SocialImage

### matchesMetadataSelector

### metadataDocumentSourceStem

### nonPublicMetadata

### resolveMetadata

Compute a single public route/indexing view before deriving crawler and card metadata.

```typescript
/** Compute a single public route/indexing view before deriving crawler and card metadata. */
export declare function resolveMetadata(options: ResolveOptions): {
    byDocument: Map<string, Resolution>;
    indexable: Document[];
    robots: {
        allow: readonly string[] | undefined;
        disallow: readonly string[] | undefined;
    };
};
```
