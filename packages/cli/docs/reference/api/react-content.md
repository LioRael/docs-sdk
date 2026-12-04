# React content rendering

## Exports

Import from `@docs-sdk-dev/react/content`. Inspect the installed entry’s TypeScript declarations for full signatures.

### BuiltRequest

### Callout

```typescript
export declare const Callout: {
    Root(props: ComponentProps<"aside">): ReactNode;
    Title: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLElement>, HTMLElement>) => ReactNode;
    Content: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLDivElement>, HTMLDivElement>) => ReactNode;
};
```

### Cards

### Content

Render a semantic fragment in a React view. Native page children already carry the compiled document body.

```typescript
/** Render a semantic fragment in a React view. Native page children already carry the compiled document body. */
export declare function Content({ content, document, context, projections, facts, renderers, profile, source, }: ContentProps): import("react").FunctionComponentElement<import("react").FragmentProps> | import("react").DetailedReactHTMLElement<{
    key: number | undefined;
    className: string;
}, HTMLElement>;
```

### ContentProps

### DocumentContent

```typescript
export declare function DocumentContent({ document, renderers, locale, labels, profile, surface, resourceBase, nativeBody, section, restricted, previews, ExampleStatus, }: {
    document: Document;
    section?: string;
    renderers?: Renderers;
    locale?: string;
    labels?: Labels;
    profile?: string;
    surface?: ContentRenderContext["surface"];
    resourceBase?: string;
    nativeBody?: boolean;
    restricted?: true;
    previews?: IslandPreviews;
    /** Renders after each example whose verification the publication recorded, such as `verifiedExamplesTheme`'s badge. */
    ExampleStatus?: (props: ExampleStatusProps) => ReactNode;
}): ReactNode;
```

### FileList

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

### IslandPreviews

### Media

### PanelProps

### PlaygroundValue

### Reference

### ReferenceTarget

### RequestSnapshot

### ResolvedReference

### Steps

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

### TypeTable

### buildRequest

The URL, headers and body to send. Empty optional values are left out; an invalid JSON body is an error with
`field: "body"` so the panel can point at it.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### createApiRequestBehavior

### createHeadingBehavior

### createPlaygroundBehavior

### createReferenceBehavior

Resolve against the host's current Reader; opening a link never requires fetching its article body.

### credentialKey

### defaultRenderers

### initialValues

The starting value of every field: parameter examples and the body example. Credentials always start empty.

### parameterKey

Field keys: `param:<in>:<name>`, `credential:<scheme>` (and `credential:<scheme>:password` for Basic) and `body`.

### renderArtifact
