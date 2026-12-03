# React reading

## Exports

Import from `@docs-sdk-dev/react/reading`.

### Reading

```typescript
export declare const Reading: {
    Progress: typeof ReadingProgress;
    Mode: typeof ReadingMode;
    Preference: typeof ReadingPreference;
};
```

### useReadingProgress

```typescript
export declare function useReadingProgress(marker: ElementRef, options?: {
    article?: ElementRef;
    viewport?: ElementRef;
    disabled?: boolean;
}): number | undefined;
```

### createReadingProgressBehavior

Observe reading progress for the document containing this element.

```typescript
/** Observe reading progress for the document containing this element. */
export declare function createReadingProgressBehavior(element: HTMLElement, notify: (percent: number) => void, options?: Omit<Parameters<typeof observeDocumentReadingProgress>[2], "signal"> & {
    signal?: AbortSignal;
}): {
    destroy: () => void;
};
```
