# React navigation

## Exports

Import from `@docs-sdk-dev/react/navigation`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AdjacentPages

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

### DimensionSwitcher

### DocsLink

### EditionNavigation

### MobileTableOfContents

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

### NavigationTree

### NavigationTreeInput

### NavigationTreeProps

### Pagination

```typescript
export declare const Pagination: typeof NavigationPagination & {
    readonly Root: "nav";
    readonly Previous: typeof PreviousPage;
    readonly Next: typeof NextPage;
};
```

### TableOfContents

### createNavigationBehavior

A host supplies the current document and, optionally, a placement retained by its router.

### createNavigationTreeModel

### navigationWindow

A window keeps the first and last siblings and the links into adjacent windows reachable without JavaScript.

### resolveNavigationState

### visibleNavigationSiblings
