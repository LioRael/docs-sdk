# @docs-sdk-dev/web/search-contract

## 导出 [#exports]

从 `@docs-sdk-dev/web/search-contract` 导入。完整签名见已安装入口的 TypeScript 声明。

### SearchFilterOptions

静态索引清单记录搜索框可用的筛选条件。包括导航顺序中的顶级栏目（有至少两个时）、非默认栏目标签，以及各页声明的全部标签。没有可用条件时省略。

### SiteSearchRecord

站点索引的搜索记录。页面 frontmatter 声明 `tags` 时，可借此缩小结果范围。

### searchFields

站点搜索读取的字段及各自权重，由索引和搜索框共用。

### searchShortcut
