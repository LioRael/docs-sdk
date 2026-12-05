# React 目录

## 导出 [#exports]

从 `@docs-sdk-dev/react/outline` 导入。完整签名见已安装入口的 TypeScript 声明。

### Outline

```typescript
export declare const Outline: {
    Root: typeof Root;
    List: typeof List;
    Item: typeof Item;
    Label: typeof OutlineLink;
    Indicator: typeof Indicator;
};
```

### OutlineBranch

### OutlineEntry

### OutlineLink

### OutlineProjection

用于进一步组织内存视图。回调接收规范条目。

### OutlineView

选定视图的可序列化策略。

### ScrollSpy

```typescript
export declare function ScrollSpy(options: OutlineBindingOptions): ReactNode;
```

### createAnchorNavigationBehavior

导航到确切锚点。面板接管滚动时，唯一片段仍可从 URL 访问。

```typescript
/** Navigate an exact anchor. A unique fragment remains addressable when a pane handles scrolling. */
export declare function createAnchorNavigationBehavior(options: {
    surface: Document | HTMLElement;
    scrollRoot?: HTMLElement;
    local?: boolean;
    target?(anchor: string): HTMLElement | null;
    navigated?(anchor: string): void;
}): {
    href: typeof anchorHref;
    open(anchor: string, intent?: {
        smooth?: boolean;
        focus?: boolean;
    }): boolean;
    openLocalFragment(hash: string): boolean;
};
```

### createOutlineBehavior

将行为绑定到最近的文档区域，包括嵌入文档。

```typescript
/** Bind behavior to the closest document surface, including an embedded document. */
export declare function createOutlineBehavior(element: HTMLElement, options?: Omit<DocumentOutlineOptions, "signal"> & {
    signal?: AbortSignal;
}): {
    current: () => string | undefined;
    open: (...args: Parameters<(anchor: string, intent?: Parameters<(anchor: string, intent?: {
        smooth?: boolean;
        focus?: boolean;
    }) => boolean>[1]) => boolean>) => boolean;
    refresh: () => void;
    destroy: () => void;
};
```

### createScrollSpyBehavior

观察一个宿主区域，其中的所有目录副本共用一个帧及监听器。

```typescript
/** Observe one host surface, sharing one frame and one listener across all its TOC copies. */
export declare function createScrollSpyBehavior(options: {
    surface: Document | HTMLElement;
    scrollRoot?: HTMLElement;
    links(): HTMLAnchorElement[];
    target?(anchor: string): Element | null;
    signal?: AbortSignal;
    observeChanges?: boolean;
    onRefresh?(): void;
    onChange?(anchor: string | undefined): void;
}): {
    refresh: () => void;
    destroy: () => void;
    current: () => string | undefined;
};
```

### defineOutline

### mountDocumentOutline

### outlineTree

按可见父项分组所选目录，无需文档本身或检查 DOM。

### outlineViews

### semanticOutline

验证并选择规范目录中的条目。父项隐藏时将子项提升。

### useOutline

```typescript
export declare function useOutline(surfaceRef: RefObject<HTMLElement | null>, options?: OutlineBindingOptions): string | undefined;
```
