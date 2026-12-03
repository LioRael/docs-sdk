# React content rendering

## Exports

Import from `@docs-sdk-dev/react/content`.

### Content

Render a semantic fragment in a React view. Native page children already carry the compiled document body.

```typescript
/** Render a semantic fragment in a React view. Native page children already carry the compiled document body. */
export declare function Content({ content, document, context, projections, facts, renderers, profile, source, }: ContentProps): import("react").DetailedReactHTMLElement<{
    key: number | undefined;
    className: string;
}, HTMLElement>;
```

### DocumentContent

```typescript
export declare function DocumentContent({ document, renderers, locale, profile, surface, resourceBase, nativeBody, section, restricted, previews, }: {
    document: Document;
    section?: string;
    renderers?: Renderers;
    locale?: string;
    profile?: string;
    surface?: ContentRenderContext["surface"];
    resourceBase?: string;
    nativeBody?: boolean;
    restricted?: true;
    previews?: IslandPreviews;
}): ReactNode;
```

### Heading

```typescript
export declare const Heading: {
    Root({ depth, anchor, ...props }: Omit<ComponentProps<"h2">, "id"> & {
        depth: 1 | 2 | 3 | 4 | 5 | 6;
        anchor: string;
    }): ReactNode;
    Anchor({ anchor, ...props }: Omit<ComponentProps<"a">, "href"> & {
        anchor: string;
    }): ReactNode;
};
```

### Table

```typescript
export declare const Table: {
    Root: (props: import("react").DetailedHTMLProps<import("react").TableHTMLAttributes<HTMLTableElement>, HTMLTableElement>) => ReactNode;
    Header: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>) => ReactNode;
    Body: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>) => ReactNode;
    Row: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLTableRowElement>, HTMLTableRowElement>) => ReactNode;
    Cell: (props: import("react").DetailedHTMLProps<import("react").TdHTMLAttributes<HTMLTableDataCellElement>, HTMLTableDataCellElement>) => ReactNode;
    HeaderCell: (props: import("react").DetailedHTMLProps<import("react").ThHTMLAttributes<HTMLTableHeaderCellElement>, HTMLTableHeaderCellElement>) => ReactNode;
};
```

### Callout

```typescript
export declare const Callout: {
    Root(props: ComponentProps<"aside">): ReactNode;
    Title: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLElement>, HTMLElement>) => ReactNode;
    Content: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLDivElement>, HTMLDivElement>) => ReactNode;
};
```
