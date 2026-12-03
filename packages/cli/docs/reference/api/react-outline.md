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
