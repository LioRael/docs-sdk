# React 导航

## 导出 [#exports]

从 `@docs-sdk-dev/react/navigation` 导入。完整签名见已安装入口的 TypeScript 声明。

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

宿主提供当前文档以及可选的、由路由器保留的导航位置。

### createNavigationTreeModel

### navigationWindow

窗口保留首尾同级条目和进入相邻窗口的链接，禁用 JavaScript 时也能访问。

### resolveNavigationState

### visibleNavigationSiblings
