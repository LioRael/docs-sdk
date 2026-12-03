# React bound document parts

## Exports

Import from `@docs-sdk-dev/react/document/client`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Document

```typescript
export declare const Document: {
    Outline: typeof DocumentOutline;
    Root: typeof Root;
    Title: typeof Title;
    Description: typeof Description;
    Content: typeof Content;
    Section: typeof Section;
    Metadata: typeof Metadata;
    Source: typeof Source;
    LastUpdated: typeof LastUpdated;
    EditLink: typeof EditLink;
};
```

### PublishedDocument

### useCurrentDocument

```typescript
export declare function useCurrentDocument(): {
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
} & {
    status: "exact";
    document: {
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
        description?: string;
        meta?: Record<string, unknown>;
        origin?: {
            kind: "generated" | "overlay" | "authored";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "template" | "replacement" | "markdown";
        template?: {
            id: string;
            revision: string;
        };
        provenance: import("@docs-sdk-dev/core").Provenance[];
        markdown: string;
        sections: {
            id: string;
            title?: string;
            documentOffset?: number;
            markdown: string;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/core").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
        }[];
        losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
            section: string;
        })[];
    };
    selectOutline(view?: OutlineProjection | string): NonNullable<ReturnType<import("@docs-sdk-dev/web/runtime").DocsRuntime["reader"]["outline"]>> | ReturnType<typeof import("@docs-sdk-dev/core").documentParts>["outline"];
    read(section?: string): ReturnType<import("@docs-sdk-dev/web/runtime").DocsRuntime["reader"]["read"]>;
};
```
