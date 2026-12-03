# React dimensions

## Exports

Import from `@docs-sdk-dev/react/dimension-picker`.

### Dimension

```typescript
export declare const Dimension: {
    Picker: typeof DimensionPicker;
    Select: typeof DimensionSelect;
    DocumentPicker: typeof DocumentDimensionPicker;
    ContextPicker: typeof ContextDimensionPicker;
    BoundPicker: typeof BoundDimensionPicker;
    Switcher: typeof DimensionSwitcher;
    Parts: typeof DimensionSelectParts;
};
```

### DimensionPicker

```typescript
export declare function DimensionPicker({ dimension, label, text, navigate }: {
    dimension: EditionSwitcher;
    label: string;
    text?: EditionText;
    navigate(route: string): void;
}): ReactNode;
```

### useDimensionBehavior

```typescript
type UseDimensionBehaviorResult = ReturnType<typeof import("@docs-sdk-dev/react/dimension-picker").useDimensionBehavior>
export declare function useDimensionBehavior(manifest: Manifest): UseDimensionBehaviorResult
```
