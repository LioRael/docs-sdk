# Solid 运行时

## 导出 [#exports]

从 `@docs-sdk-dev/solid` 导入。完整签名见已安装入口的 TypeScript 声明。

### CodePresentation

### Content

### DocsLayoutProps

### DocsProvider

```typescript
export declare const DocsProvider: import("solid-js").Context<DocsRuntime>;
```

### DocsRuntime

```typescript
export interface DocsRuntime {
    reader: ReturnType<typeof createReader>;
    search(text: string, options?: RuntimeSearchOptions): Promise<SearchResult[]>;
    present: ReturnType<typeof createDocumentPresenter>;
}
```

### DocumentState

### NativeContent

### NativeContentProps

### NativePageProps

### ReaderRuntimeOptions

### RuntimeReader

固定修订版的 Reader，或由宿主管理的显式适配器。

### RuntimeSearchOptions

### SearchFilterOptions

静态索引清单记录搜索框可用的筛选条件。包括导航顺序中的顶级栏目（有至少两个时）、非默认栏目标签，以及各页声明的全部标签。没有可用条件时省略。

### SiteRenderTheme

### SiteSearchRecord

站点索引的搜索记录。页面 frontmatter 声明 `tags` 时，可借此缩小结果范围。

### SiteTheme

### ThemeRegionProps

### buildSite

将 Solid 渲染器和客户端包构建到 `stage`。启用 `cache` 时，工具链修订版、适配器、声明的示例以及所有打包模块均不变才会复用。任何打包文件的改动都会使缓存失效。样式表在复用之后生成，因此不影响缓存。

### createDocsRuntime

```typescript
export declare function createDocsRuntime<R>(options: ReaderRuntimeOptions<R> & {
    registry: R;
}): DocsRuntime & {
    registry: R;
    facts: RuntimeFacts;
};
export declare function createDocsRuntime<R = undefined>(options: ReaderRuntimeOptions<R>): DocsRuntime & {
    registry: R | undefined;
    facts: RuntimeFacts;
};
export declare function createDocsRuntime(manifest: Manifest, readText: (path: string) => Promise<string>, navigation?: NavigationOptions): DocsRuntime;
```

### createDocumentPresenter

```typescript
export declare function createDocumentPresenter(documents: readonly NavigableDocument[], options?: NavigationOptions, outline?: Manifest["outlineView"]): (document: Parameters<typeof documentParts>[0]) => {
    navigation: import("@docs-sdk-dev/core").Navigation;
    outline: import("@docs-sdk-dev/core").OutlineItem[];
};
```

### createPublishedDocumentPresenter

### searchFields

站点搜索读取的字段及各自权重，由索引和搜索框共用。

### searchFiles

基于搜索记录构建的站点搜索索引，采用与 Lenso Docs 相同的 ZBSearch 静态分片。搜索框只下载词典和查询需要的分片。记录仅保留结果显示所需数据，Agent 可读取完整索引 `search.json`。

### useDocsSearch

### useDocument

### useNativePage
