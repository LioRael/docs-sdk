# @docs-sdk-dev/core/reader

## 导出 [#exports]

从 `@docs-sdk-dev/core/reader` 导入。完整签名见已安装入口的 TypeScript 声明。

### ArtifactInventory

各已发布文件确切字节的 SHA-256，清单自身除外。

### CodeSearchPolicy

### Contract

可验证的文档承诺。变体违反承诺时 `check` 返回说明，否则返回 `null`。规则应检查语义模型中的确定性事实。

### ContractConfig

项目级设置。例外指向实体 ID（全部变体）或变体 ID，并附带理由。

### ContractFinding

### ContractReport

### ContractSeverity

### ContractView

契约检查允许的读取接口，内存语义 Reader 符合该契约。

### CoveragePage

### EditionChoice

一个维度的某个值。返回只改变此维度的版本。不存在时没有路由。

### EditionLink

### EditionPart

渲染元素描述，包括元素、属性和文字。适配器直接展开 `attrs`。

### EditionResolution

读者按上下文得到的版本。`exact` 为匹配项，`fallback` 为缺失译文时的原文，`entry` 为该文档在目标版本缺失时的版本首页，或返回 `unavailable` 及可用版本。

### EditionSwitcher

当前文档某个维度的选项。

### EditionText

版本切换部件显示的文案，默认用 `englishEditionText`，站点可传入当前语言的标签。

### Editions

### EditionsOptions

### EditionsState

### EvaluationAnswers

### ExternalReference

指向独立核验发布物的引用，含显式指定的目标版本请求。

### FileChange

### ImpactReport

### ImpactSemantics

最小读取接口，`createSemanticReader` 和 `createSemanticLoader` 都符合。

### LocalizedText

所有语言共用的文本，或各语言使用自己的文本，例如 `{ "en": "Guides", "fr": "Guides pratiques" }`。

### Manifest

### NavigableDocument

导航所需的文档字段，编译文档和清单条目均符合该结构。

### Navigation

### NavigationGroup

### NavigationItem

### NavigationNode

导航树中的作用域，依次包含自己的页面和嵌套作用域，例如 `reference/pets` 归 `reference`。`active` 标记当前页面路径上的作用域。自身没有页面但有下级作用域时，仍会显示。

### NavigationOptions

只对文档分组一次，然后从分组计算各页的导航。站点会在每页渲染导航，逐页重新分组会使构建时间随文档数呈平方增长。

### NavigationPlacement

### OutlineBranch

### OutlineContribution

用生产方所属领域的术语描述渲染锚点。

### OutlineDefinition

编写定义。省略名称时由发现流程提供。

### OutlineEntry

### OutlineItem

页面「本页目录」列出具名章节及各节最浅的标题。具名章节下的标题缩进一层，更深的标题不显示，以保持目录简短。

### OutlineProjection

用于进一步组织内存视图。回调接收规范条目。

### OutlineSetting

`null` 清除继承策略并恢复宿主的默认视图。

### OutlineView

选定视图的可序列化策略。

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedNavigation

### ReadingPreferences

### RegisteredDimension

### RelationQuery

### Resolution

确切匹配要求变体声明的每个维度都等于请求值。请求中多余维度会忽略，因此不依赖语言的实体在任意语言请求下都能解析。部分匹配不会作为回退返回。

### RetrievalDataset

### RetrievalQuestion

### ScopeBreadcrumb

### SearchEntry

搜索索引中的一个章节版本。词项用加权次数表示，标题的权重高于正文。

### SearchIndex

### SearchQueryOptions

### SearchRecord

供自行分词和评分的搜索引擎使用的章节版本文本，例如静态搜索索引。与 `buildSearchIndex` 计入的内容一致，包括页面标题、章节标题、子标题、第一节中的页面描述及去掉代码块的章节正文。

### SearchResult

### SemanticDiff

### SourceIndex

将源路径映射到其自身证据或出边证据提及该路径的实体变体。从语义索引派生，无需手工维护。

### SourceRole

### TraceOptions

### TraceStep

### VariantChange

### analyzeImpact

说明一组文件修改波及哪些文档、章节和实体。从出处中列有改动文件的变体开始，沿 `derivedFrom` 反查哪些产物使用改动事实，沿 `contains` 反查包含改动部分的整体。按版本上下文匹配，使法语片段的变更不会误标英文页。报告为每篇文档列出原因。

### auditReferenceCoverage

在同一版本中审计宿主选定的页面和独立来源清单，也会检查对已移除事实的引用。

### buildNavigation

导航在各作用域内按初次出现的顺序列出文档实体，每个一次。链接选择与当前页共享最多维度值的版本，存在对应版本时保留读者的语言和软件版本。Reader 仍按确切上下文解析事实。当前文档有多个版本时，`editions` 会全部列出。

### buildSearchIndex

### buildSourceIndex

### builtInContracts

### checkContracts

对照语义索引检查契约。`only` 将只检查变化的运行限定到指定变体 ID。例外过期诊断也限定到变更目标。例外覆盖多个版本时，其状态还考虑所选范围外版本中符合条件的违规。配置有误时抛出异常。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### closestSubheading

搜索结果指向与查询共有词最多的子标题。完整词计全分，至少四个字母的查询词匹配索引词前缀时计半分。没有共有词时无结果。

### createDimensionInspector

只读上下文检查也可供没有可变选择状态的固定宿主使用。

### createEditions

### createNavigation

### createPublicationProjectionCatalog

标准静态发布器的交付契约。

### createReader

### createReferenceReader

### createSearch

对与上下文兼容的章节版本应用 BM25 排序（k1 1.2，b 0.75）。查询按 `queryTerms` 排序，因此语言中的功能词不计入。前缀匹配代替词干提取，同分按章节 ID 排序。

### createSearchRecordBuilder

复用上一次构建的 Markdown 文本提取结果。记录元数据始终从当前文档读取。

### createSemanticLoader

基于分片构建产物的读取运行时。仅加载请求实体所在的分片，追踪时也读取沿途实体分片。各分片包含某个主题的实体及相关联的全部关系。

### createSemanticReader

在完整的内存语义索引上运行读取层，无需构建工具链、文件系统或 DOM。

### decodeArtifactInventory

解码供整目录验证和按需读取共用的 v1 产物清单。

### decodeSemanticShard

将序列化分片展开成实体和关联，恢复其中压缩保存的 ID 与出处。

### defineClaim

在语义事实的公开字段上检查区分类型的字面量预期。

### defineOutline

### diffArtifacts

稳定路径，包括只有一个发布物包含的资源。

### diffSemanticIndexes

逐变体比较两个语义索引中的数据。修订号包含整份源文件的修订，文件一改就会影响它定义的全部实体，因此数据相等才准确反映事实或章节是否变化。`changedFiles` 列出变体变更前后出处中指出的改动文件。原因列表为空时，改动来自索引无法归因的代码，例如项目定义导入的辅助模块。

### dimensionPersistenceBinding

寻址显式绑定到本维度语义选择的上下文键。

### doc

### documentKey

### documentMarkdown

### documentMarkdownTitle

### documentParts

### editSource

人工编辑以修改页面的项目文件，即该条目的来源文件，不指向包模板。

### editionChoiceText

### editionLabel

### editionParts

与 UI SDK 基础部件类似的框架无关版本切换部件。各部件说明元素、属性（ARIA、`data-slot` 名称、用于样式的状态属性）和文字。Solid、React 或其他适配器均可渲染。链接及纯文本可在禁用 JavaScript 时使用。

- `root`：`data-slot="editions"`。
- `dimensions[]`：以维度名为可访问标签的 `nav`（`data-slot="edition-dimension"`、`data-dimension`），各值对应一个选项。可用时是链接，当前页带 `aria-current`，回退或进入版本首页时带 `data-via`。缺少版本时是带 `data-unavailable` 的纯文本。
- `list`：文档有多个版本时，列出全部组合（`data-slot="edition-list"`）。

### englishEditionText

### evaluateAnswers

独立于检索评分评估显式答案断言，无需执行网络或模型调用。

### evaluateRetrieval

确定性检索评估，检查预期章节是否在所请求版本的前 k 条结果中，以及引用的来源是否正确。无需模型判断。

### indexSearchRecords

### isPublicationPath

发布物中的原始文件名都相对于宿主管理的同一个目录。URL 宿主会分别编码各路径段。

### languageName

语言使用自己的名称，例如 fr 显示为 “Français”。其他内容沿用原文。

### localeAlternates

页面语言替代链接指向同一文档中仅 `locale` 不同的版本。只有一种语言时不生成。搜索引擎用 `hreflang` 引导读者进入相应译文。

### localeDimension

Find the edition dimension that carries locale semantics, including older publications.

### localizedText

按语言解析文本，依次匹配地区标签、语言（如 `fr-CA` 使用 `fr`）、`fallback`（项目默认语言）及第一个给定值。普通字符串在所有语言中相同。

### localizedTitles

为某种语言解析出的章节及目录标题。

### matchedRanges

查询词在显示文本中的位置，用排序后互不重叠的 `[start, end)` 偏移表示，以便高亮结果。匹配遵循排序方式：忽略功能词，camelCase 部分可以单独匹配，至少四个字母的查询词可标记较长匹配词的前缀，例如 “valid” 匹配 “validation” 的开头。

### navigationPath

文档的首次编排位置为默认位置。保留了位置的宿主也可选择其他路径。

### openPinnedReader

### outlineTree

按可见父项分组所选目录，无需文档本身或检查 DOM。

### outlineViews

### pageOutline

同时支持编译文档（标题在产物上）和清单条目（标题在章节上）。

### queryTerms

查询中承载意义的分词，省略该语言的功能词。语言取自地区标签（`fr-CA` 用 `fr`）；没有语言时使用默认界面语言英语，语言没有内置列表时保留全部。查询全是功能词时仍保留它们，以便找到结果。

### readPublicationArtifacts

依次产生发布清单、其余已验证文件和确切的产物清单字节，最后一项作为完整复制的回执。

### readingContext

### resolveContext

### resolveDocumentContext

选择兼容且最具体的发布选择器。无法比较的匹配仍为歧义。

### scopeBreadcrumbs

使用与导航相同的标签和路由，从外到内读取当前作用域路径。

### scopeLabel

### searchRecords

### sectionMarkdown

### segmentSearchText

在搜索引擎构建或查询索引前，为中日韩正文插入词边界。

### selectNavigationView

### semanticOutline

验证并选择规范目录中的条目。父项隐藏时将子项提升。

### sharedPageContext

规范路由维度决定文档版本。公开的 `pm` 偏好决定其他页面上的安装示例。

### splitSearchIndex

站点有至少两种语言时，每种语言分别建索引，保留它自己的条目和无语言的条目。这就是以该语言搜索可能返回的范围。语言数不足时返回空。

### tokenize

将任何文字系统中字母和数字组成的词转为小写。camelCase 标识也会拆词，例如 `defaultOpen` 能匹配 “defaultopen” 和 “open”。中日韩单字仍可搜索。
