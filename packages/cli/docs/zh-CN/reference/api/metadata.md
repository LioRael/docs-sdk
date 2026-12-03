# 元数据解析

## 导出 [#exports]

从 `@docs-sdk-dev/core/metadata` 导入。完整签名见已安装入口的 TypeScript 声明。

### GeneratedImage

### GeneratedImageInput

### MetadataDiagnostic

### MetadataInput

```typescript
export interface MetadataInput {
    title?: string | {
        template?: string;
        default?: string;
        absolute?: string;
    } | null;
    description?: string | null;
    canonical?: string | null;
    openGraph?: {
        title?: string | null;
        description?: string | null;
        siteName?: string | null;
        type?: "website" | "article";
        image?: OgImageInput;
    } | null;
    twitter?: {
        card?: "summary" | "summary_large_image";
        title?: string | null;
        description?: string | null;
        image?: string | SocialImage | null;
        site?: string | null;
        creator?: string | null;
    } | null;
    indexing?: boolean | {
        latestVersion?: boolean;
        include?: readonly MetadataSelector[];
        exclude?: readonly MetadataSelector[];
    } | null;
    robots?: {
        follow?: boolean;
        archive?: boolean;
        disallow?: readonly string[];
        allow?: readonly string[];
    } | null;
    jsonLd?: false | readonly JsonValue[] | null;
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
        type: "website" | "article";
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

在生成爬虫和分享卡片元数据前，先计算统一的公开路由和索引视图。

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
