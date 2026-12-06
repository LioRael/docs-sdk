# @docs-sdk-dev/web/theme

## 导出 [#exports]

从 `@docs-sdk-dev/web/theme` 导入。完整签名见已安装入口的 TypeScript 声明。

### DocsLayoutProps

### DocsRegions

### ExampleStatusProps

页面上某个示例的验证记录，供主题的 ExampleStatus 使用。

### NativeDocsTheme

### RegionName

### ThemeAccessProps

### ThemeRegionProps

### ThemeSlot

### completeDocsRegions

### composeNativeTheme

### composeThemes

按顺序组合主题插件。渲染器合并。两个插件包裹同一区域时，后者包裹前者输出，因此公告和 Ask AI 按钮可以共同扩展顶栏。替换区域且不渲染子项的插件会在该处截断组合链。

### docsChrome

### docsLayoutMode

### docsPageRegions

### hasChangingShellSlots

Slots outside the article and outline must remain stable during soft navigation.

### isStaticRegion

### resolveDocsLayout

### staticRegion

标记在每页围绕其子项渲染相同标记的区域组件，例如站点横幅。其内容在页面之间相同，因此保留软导航。
