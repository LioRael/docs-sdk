# React 主题

## 导出 [#exports]

从 `@docs-sdk-dev/react/theme` 导入。完整签名见已安装入口的 TypeScript 声明。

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

按顺序组合主题插件，合并渲染器，由后续插件包裹较早插件的区域。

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

针对可信宿主选择器的 CSS。可在所选元素设置 `data-docs-theme` 以覆盖系统外观。

```typescript
/** CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance. */
export declare function themeTokenStyles(theme: ResolvedTheme, scope?: string): string;
```

### uiSdkTheme
