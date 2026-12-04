# React server document parts

## Exports

Import from `@docs-sdk-dev/react/document`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Document

```typescript
export declare const Document: {
    Root: typeof Root;
    Content: typeof Content;
    Section: typeof Section;
    Outline: typeof DocumentOutline;
    Title({ document, level, ...props }: import("react").ComponentPropsWithoutRef<"h1"> & {
        document: Pick<Parts.DocumentDetails, "title">;
        level?: Parts.DocumentHeadingLevel;
    }): ReactElement<import("react").ComponentPropsWithoutRef<"h1">>;
    Description({ document, ...props }: import("react").ComponentPropsWithoutRef<"p"> & {
        document: Pick<Parts.DocumentDetails, "description">;
    }): ReactElement<import("react").ComponentPropsWithoutRef<"p">> | null;
    Metadata({ document, fields, render, ...props }: import("react").ComponentPropsWithoutRef<"dl"> & {
        document: Pick<Parts.DocumentDetails, "meta" | "showMetadata">;
        fields?: readonly string[];
        render?(key: string, value: unknown): ReactNode;
    }): ReactElement<import("react").ComponentPropsWithoutRef<"dl">> | null;
    Source<D extends Parts.DocumentDetails>({ document, section, href, label, ...props }: import("react").ComponentPropsWithoutRef<"ul"> & {
        document: D;
        section?: string;
        href?(source: import("@docs-sdk-dev/core").Provenance, document: D): string | undefined;
        label?(source: import("@docs-sdk-dev/core").Provenance): string;
    }): ReactElement<import("react").ComponentPropsWithoutRef<"ul">>;
    LastUpdated<D extends Parts.DocumentDetails>({ document, when, format, ...props }: import("react").ComponentPropsWithoutRef<"time"> & {
        document: D;
        when?(document: D): Date | string | undefined;
        format?(date: Date): string;
    }): ReactElement<import("react").ComponentPropsWithoutRef<"time">> | null;
    EditLink<D extends Parts.DocumentDetails>({ document, href, ...props }: Omit<import("react").ComponentPropsWithoutRef<"a">, "href"> & {
        document: D;
        href(source: string, document: D): string | undefined;
    }): ReactElement<import("react").ComponentPropsWithoutRef<"a">> | null;
};
```

### DocumentDetails

```typescript
export interface DocumentDetails {
    title: string;
    description?: string;
    meta?: Record<string, unknown>;
    showMetadata?: readonly string[];
    provenance: readonly Provenance[];
    sections: readonly {
        id: string;
        title?: string;
        provenance?: readonly Provenance[];
        artifacts?: readonly {
            provenance: readonly Provenance[];
        }[];
    }[];
}
```

### DocumentHeadingLevel
