# Solid outline

## Exports

Import from `@docs-sdk-dev/solid/outline`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Outline

```typescript
export declare const Outline: {
    Root: typeof Root;
    List: import("solid-js").Component<JSX.OlHTMLAttributes<HTMLOListElement> & JSX.Properties<HTMLOListElement>>;
    Item: import("solid-js").Component<JSX.LiHTMLAttributes<HTMLLIElement> & JSX.Properties<HTMLLIElement>>;
    Label: typeof OutlineLink;
    Indicator: typeof Indicator;
};
```

### OutlineBranch

### OutlineEntry

### OutlineLink

### OutlineProjection

Additional organization for an in-memory view. Callbacks receive canonical entries.

### OutlineView

Serializable policy for a selected view.

### ScrollSpy

```typescript
export declare function ScrollSpy(props?: Parameters<typeof createOutlineBinding>[1]): import("solid-js").Element;
```

### createAnchorNavigationBehavior

Navigate an exact anchor. A unique fragment remains addressable when a pane handles scrolling.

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

Bind behavior to the closest document surface, including an embedded document.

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

### createOutlineBinding

```typescript
export declare function createOutlineBinding(marker: () => HTMLElement | undefined, options?: {
    scrollRoot?: HTMLElement;
    onChange?(anchor: string | undefined): void;
    navigated?(anchor: string): void;
}): import("solid-js").SourceAccessor<string | undefined>;
```

### createScrollSpyBehavior

Observe one host surface, sharing one frame and one listener across all its TOC copies.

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

Group a selected outline by visible parent without needing the document or inspecting the DOM.

### outlineViews

### semanticOutline

Validate and select entries from the canonical outline. A hidden parent promotes its children.
