# React themes

## Exports

Import from `@docs-sdk-dev/react/theme`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ContentRenderContext

### ContentRendererProps

### ContentRenderers

### DocsLayout

```typescript
export declare function DocsLayout({ theme, surface, regions, ...props }: Omit<DocsLayoutProps, "regions"> & {
    theme?: ReactDocsTheme;
    surface?: "embedded" | "page";
    regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>;
}): ReactNode;
```

### DocsLayoutProps

### DocsRegions

### ReactDocsTheme

### ThemeRegionProps

### appearanceScript

### composeThemes

Compose theme plugins in order: renderers merge and later plugins wrap earlier ones' regions.

### defineRenderers

### defineTheme

```typescript
export declare function defineTheme({ extends: parent, ...overrides }: ReactDocsTheme & {
    extends?: ReactDocsTheme;
}): ReactDocsTheme;
```

### defineThemeProfile

### defineTokens

```typescript
export declare function defineTokens(preset: ThemePreset): ThemePreset;
```

### resolveTheme

### staticRegion

Mark a region component that renders the same markup on every page around its children, such as a site banner.
Soft navigation keeps working with it, since nothing it adds changes between pages.

### themeRenderers

### themeTokenStyles

CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance.

```typescript
/** CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance. */
export declare function themeTokenStyles(theme: ResolvedTheme, scope?: string): string;
```

### uiSdkTheme
