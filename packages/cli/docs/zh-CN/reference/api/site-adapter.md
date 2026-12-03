# @docs-sdk-dev/site/adapter

## 导出 [#exports]

从 `@docs-sdk-dev/site/adapter` 导入。完整签名见已安装入口的 TypeScript 声明。

### CodePresentation

### DocsLayoutProps

### SearchFilterOptions

静态索引清单记录搜索框可用的筛选条件。包括导航顺序中的顶级栏目（有至少两个时）、非默认栏目标签，以及各页声明的全部标签。没有可用条件时省略。

### SitePageRenderInput

项目完整 Site HTML 渲染器可用的输入。

### SiteRenderTheme

### SiteSearchRecord

站点索引的搜索记录。页面 frontmatter 声明 `tags` 时，可借此缩小结果范围。

### SiteSsrInput

### SiteTheme

### ThemeRegionProps

### buildSite

将 Solid 渲染器和客户端包构建到 `stage`。启用 `cache` 时，工具链修订版、适配器、声明的示例以及所有打包模块均不变才会复用。任何打包文件的改动都会使缓存失效。样式表在复用之后生成，因此不影响缓存。

### openSiteSsr

加载一次可信的服务端构建，再通过完整 Site 框架渲染任意已发布路由。

### searchFields

站点搜索读取的字段及各自权重，由索引和搜索框共用。

### searchFiles

基于搜索记录构建的站点搜索索引，采用与 Lenso Docs 相同的 ZBSearch 静态分片。搜索框只下载词典和查询需要的分片。记录仅保留结果显示所需数据，Agent 可读取完整索引 `search.json`。
