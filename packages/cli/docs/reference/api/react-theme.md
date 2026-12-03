# React themes

## Exports

Import from `@docs-sdk-dev/react/theme`.

### defineTheme

```typescript
export declare function defineTheme({ extends: parent, ...overrides }: ReactDocsTheme & {
    extends?: ReactDocsTheme;
}): ReactDocsTheme;
```

### defineTokens

```typescript
export declare function defineTokens(preset: ThemePreset): ThemePreset;
```

### DocsLayout

```typescript
export declare function DocsLayout({ theme, surface, regions, ...props }: Omit<DocsLayoutProps, "regions"> & {
    theme?: ReactDocsTheme;
    surface?: "page" | "embedded";
    regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>;
}): ReactNode;
```

### themeTokenStyles

CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance.

```typescript
/** CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance. */
export declare function themeTokenStyles(theme: ResolvedTheme, scope?: string): string;
```
