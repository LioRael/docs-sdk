# React reading

## Exports

Import from `@docs-sdk-dev/react/reading`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Reading

```typescript
export declare const Reading: {
    Progress: typeof ReadingProgress;
    Mode: typeof ReadingMode;
    Preference: typeof ReadingPreference;
};
```

### ReadingPreferenceHost

### RegisteredIslands

Attach a host-generated registry to the current document's own surface.

### ScrollSpy

### createReadingPreferences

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

### observeReadingProgress

Measure a document relative to the host's scroll surface. The subscription belongs to the supplied lifetime.

### useIslands

### useReadingProgress

```typescript
export declare function useReadingProgress(marker: ElementRef, options?: {
    article?: ElementRef;
    viewport?: ElementRef;
    disabled?: boolean;
}): number | undefined;
```
