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
