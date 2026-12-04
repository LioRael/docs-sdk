# Solid document parts

## Exports

Import from `@docs-sdk-dev/solid/document`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Document

```typescript
export declare const Document: {
    Outline: typeof DocumentOutline;
    Root: typeof Root;
    Title: typeof Title;
    Description: typeof Description;
    Content: typeof Content;
    Section: typeof DocumentSection;
    Metadata: typeof Metadata;
    Source: typeof Source;
    LastUpdated: typeof LastUpdated;
    EditLink: typeof EditLink;
};
```

### DocumentContentProps

### DocumentRootProps

### PublishedDocument

### useCurrentDocument

```typescript
export declare function useCurrentDocument(): Accessor<{
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
} & import("@docs-sdk-dev/web/runtime").PageModel & {
    locale: string;
    selectOutline(view?: OutlineProjection | string): NonNullable<ReturnType<NonNullable<import("@docs-sdk-dev/web/runtime").RuntimeReader["reader"]>["outline"]>> | ReturnType<typeof import("@docs-sdk-dev/core").documentParts>["outline"];
    read(section?: string, options?: import("@docs-sdk-dev/web/runtime").PageReadOptions): ReturnType<NonNullable<import("@docs-sdk-dev/web/runtime").RuntimeReader["reader"]>["read"]>;
    loadCompiledDocument(options?: {
        signal?: AbortSignal;
    }): Promise<import("@docs-sdk-dev/core").Document | undefined>;
    hasNativeView(options?: {
        signal?: AbortSignal;
    }): Promise<boolean>;
    readContext(): import("@docs-sdk-dev/core").PublishedContext | undefined;
    readContextBindings(): ReturnType<typeof import("@docs-sdk-dev/web/context-bridge").contextDimensionBindings> | undefined;
    resources: {
        read(path: string, options?: {
            signal?: AbortSignal;
        }): Promise<import("@docs-sdk-dev/web/runtime").RuntimeResource | undefined>;
    };
    actions: {
        href?: string;
        navigate?: () => void;
    };
    toJSON(): import("@docs-sdk-dev/web/runtime").PageModel;
} & {
    status: "exact";
}>;
```
