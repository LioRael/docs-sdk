# @docs-sdk-dev/web/theme

## Exports

Import from `@docs-sdk-dev/web/theme`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocsLayoutProps

### DocsRegions

### ExampleStatusProps

The recorded verification of one example on a page, for a theme's ExampleStatus.

### NativeDocsTheme

### RegionName

### ThemeAccessProps

### ThemeRegionProps

### ThemeSlot

### completeDocsRegions

### composeNativeTheme

### composeThemes

Compose theme plugins in order. Renderers merge, and when two plugins wrap the same region, the later one wraps the
earlier one's output, so a banner and an Ask AI button can both extend the header. Plugins that replace a region
without rendering its children end the chain there.

### docsChrome

### docsLayoutMode

### docsPageRegions

### hasChangingShellSlots

Slots outside the article and outline must remain stable during soft navigation.

### isStaticRegion

### resolveDocsLayout

### staticRegion

Mark a region component that renders the same markup on every page around its children, such as a site banner.
Soft navigation keeps working with it, since nothing it adds changes between pages.
