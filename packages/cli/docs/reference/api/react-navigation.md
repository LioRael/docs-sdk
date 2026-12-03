# React navigation

## Exports

Import from `@docs-sdk-dev/react/navigation`.

### Navigation

```typescript
export declare const Navigation: {
    readonly Root: "nav";
    readonly Tree: typeof NavigationTree;
    readonly Node: "li";
    readonly Group: "details";
    readonly Trigger: "summary";
    readonly Icon: "span";
    readonly Label: "span";
    readonly Item: "a";
    readonly Children: "ul";
    readonly Indicator: "span";
    readonly Breadcrumb: typeof BreadcrumbTrail & {
        readonly Root: "nav";
        readonly List: "ol";
        readonly Item: "li";
        readonly Link: "a";
        readonly Label: "span";
    };
    readonly Pagination: typeof NavigationPagination & {
        readonly Root: "nav";
        readonly Previous: typeof PreviousPage;
        readonly Next: typeof NextPage;
    };
};
```

### Breadcrumb

```typescript
export declare const Breadcrumb: typeof BreadcrumbTrail & {
    readonly Root: "nav";
    readonly List: "ol";
    readonly Item: "li";
    readonly Link: "a";
    readonly Label: "span";
};
```

### Pagination

```typescript
export declare const Pagination: typeof NavigationPagination & {
    readonly Root: "nav";
    readonly Previous: typeof PreviousPage;
    readonly Next: typeof NextPage;
};
```
