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
export declare function useCurrentDocument(): Accessor<SelectedDocument>;
```
