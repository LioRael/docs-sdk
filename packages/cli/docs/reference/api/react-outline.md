# React outline

## Exports

Import from `@docs-sdk-dev/react/outline`.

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

### ScrollSpy

```typescript
export declare function ScrollSpy(options: OutlineBindingOptions): ReactNode;
```

### useOutline

```typescript
export declare function useOutline(surfaceRef: RefObject<HTMLElement | null>, options?: OutlineBindingOptions): string | undefined;
```

### createOutlineBehavior

Bind behavior to the closest document surface, including an embedded document.

```typescript
/** Bind behavior to the closest document surface, including an embedded document. */
export declare function createOutlineBehavior(element: HTMLElement, options?: Omit<DocumentOutlineOptions, "signal"> & {
    signal?: AbortSignal;
}): {
    current: () => string | undefined;
    open: (anchor: string, intent?: {
        smooth?: boolean;
        focus?: boolean;
    } | undefined) => boolean;
    refresh: () => void;
    destroy: () => void;
};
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

### createAnchorNavigationBehavior

Navigate an exact anchor. A unique fragment remains addressable when a pane handles scrolling.

```typescript
/** Navigate an exact anchor. A unique fragment remains addressable when a pane handles scrolling. */
export declare function createAnchorNavigationBehavior(options: {
    surface: Document | HTMLElement;
    scrollRoot?: HTMLElement;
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
