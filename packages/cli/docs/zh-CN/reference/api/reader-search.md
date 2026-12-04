# @docs-sdk-dev/reader/search

## 导出 [#exports]

从 `@docs-sdk-dev/reader/search` 导入。完整签名见已安装入口的 TypeScript 声明。

### SearchEntry

搜索索引中的一个章节版本。词项用加权次数表示，标题的权重高于正文。

### SearchIndex

### SearchQueryOptions

### SearchResult

### closestSubheading

搜索结果指向与查询共有词最多的子标题。完整词计全分，至少四个字母的查询词匹配索引词前缀时计半分。没有共有词时无结果。

### createSearch

对与上下文兼容的章节版本应用 BM25 排序（k1 1.2，b 0.75）。查询按 `queryTerms` 排序，因此语言中的功能词不计入。前缀匹配代替词干提取，同分按章节 ID 排序。

### matchedRanges

查询词在显示文本中的位置，用排序后互不重叠的 `[start, end)` 偏移表示，以便高亮结果。匹配遵循排序方式：忽略功能词，camelCase 部分可以单独匹配，至少四个字母的查询词可标记较长匹配词的前缀，例如 “valid” 匹配 “validation” 的开头。

### queryTerms

查询中承载意义的分词，省略该语言的功能词。语言取自地区标签（`fr-CA` 用 `fr`）；没有语言时使用默认界面语言英语，语言没有内置列表时保留全部。查询全是功能词时仍保留它们，以便找到结果。

### segmentSearchText

在搜索引擎构建或查询索引前，为中日韩正文插入词边界。

### splitSearchIndex

站点有至少两种语言时，每种语言分别建索引，保留它自己的条目和无语言的条目。这就是以该语言搜索可能返回的范围。语言数不足时返回空。

### tokenize

将任何文字系统中字母和数字组成的词转为小写。camelCase 标识也会拆词，例如 `defaultOpen` 能匹配 “defaultopen” 和 “open”。中日韩单字仍可搜索。
