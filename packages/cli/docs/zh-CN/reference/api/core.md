# @docs-sdk-dev/core

## 导出 [#exports]

从 `@docs-sdk-dev/core` 导入。完整签名见已安装入口的 TypeScript 声明。

### AccessDefinition

### AccessOrigin

### AccessResource

### AccessRule

### AccessView

### AccessViewPlan

### Artifact

### ArtifactInventory

各已发布文件确切字节的 SHA-256，清单自身除外。

### AuditRecord

### AuthorDimensionDefinitions

### AuthoredPageData

### BrokenLink

### CallbackRead

### CodeAnnotation

显示代码中带说明（如类型或错误）的一段范围。偏移量以 UTF-16 码元计。

### CodeAnnotationInput

代码注解器可以注解的围栏代码块。`meta` 是围栏信息字符串中语言之后的部分。

### CodeAnnotations

一个代码块的类型信息。偏移量指向 `code`，即读者看到的代码。

### CodeAnnotator

在构建时注解代码块；返回 undefined 时保持原样。

### CodeSearchPolicy

### Collection

### ComponentDefinition

可在 MDX 页面使用的组件。可移植投影供 Markdown、搜索、Agent 和 Site 首屏使用。`web` 可指定 Solid 模块，Site 会在该位置挂载其默认导出。

### ComponentFramework

### ComponentProp

### ComponentProps

投影收到的属性始终包含必填项，页面有提供时也包含其他项。

### ComponentRegistry

### ComponentValue

页面属性只接受 JSON 值，页面本身不会执行代码。

### Content

### ContentCallbackHost

### ContentProvider

### ContentScope

### Contents

### Context

### ContextController

### ContextDeclaration

### ContextDefinition

### ContextKey

### ContextPersistenceBinding

### ContextRead

### ContextScope

### ContextScopeIdentity

### ContextScopeOptions

### ContextStorage

### ContextStoreOptions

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

### DefinedExample

### DerivedContextKey

### DerivedDimensionValues

声明构建时使用的语义资源引用。

### Diagnostic

### Dimension

### DimensionDefinitions

### DimensionRole

### DimensionSelection

编写时，显式声明的选项使用字面量类型，派生选项使用字符串。

### DimensionValueResources

单个发布物或授权视图中可用的资源投影。

### DiscoveredPage

文件页面中的 Markdown、结构化内容和编写模块共用同一标识与导航契约。目录路径为作用域，文件名为 ID，例如 `guide/configuration.md` 对应 `guide` 和 `configuration`。标题取首个 `# heading`，也可由 YAML frontmatter 的 `title` 指定。frontmatter 还可设置 `description`、`order`、`id`、`slug`、`scope`、`dimensionDefinitions`、`dimensions`、`translatedFrom` 和 `references`，其余字段保存为页面的 `meta`。目录的 `_meta.json` 可设置 `title` 和按顺序排列的 `pages`（文件 ID 及子目录名），其余按 `order` 再按标题排序。以 Lenso Docs 为例，`@name=value` 目录给页面添加版本，如 `cli/@version=v2/@locale=fr/install.md` 是 `cli/install` 的 v2 法语版，均无需手动注册。

编译前将 frontmatter 和首标题置空但不删行，确保诊断及出处的行号仍对应原文件。

### DocsError

### Document

### DocumentationClientEvents

### DocumentationDiagnostic

### DocumentationEvent

### DocumentationEventData

### DocumentationEventHandlers

### DocumentationEventName

### DocumentationEventPhase

### DocumentationEventSink

### DocumentationEventSubject

### DocumentationServerEvents

### EditionChoice

一个维度的某个值。返回只改变此维度的版本。不存在时没有路由。

### EditionLink

### EditionPart

渲染元素描述，包括元素、属性和文字。适配器直接展开 `attrs`。

### EditionPolicy

与 Lenso Docs 的 `editions` 类似，控制项目的版本发布方式。各字段均可选。

- `defaultVersion` / `defaultLocale`：匹配这些值的版本也可从省略值的较短 URL 访问，例如 `/cli/install/` 打开 `cli/install` 的默认版本，完整 URL 仍是规范地址。
- `locales`：站点提供的语言，页面缺少某个译文时，语言菜单仍会列出该语言。
- `fallbackToDefaultLocale`：译文缺失时，链接到同版本的 `defaultLocale` 原文，而非标为不可用。
- `entry`：作为版本首页的页面 ID，默认是 `index`。目标版本缺少当前页时，版本切换器链接到该入口。

### EditionResolution

读者按上下文得到的版本。`exact` 为匹配项，`fallback` 为缺失译文时的原文，`entry` 为该文档在目标版本缺失时的版本首页，或返回 `unavailable` 及可用版本。

### EditionSwitcher

当前文档某个维度的选项。

### EditionText

版本切换部件显示的文案，默认用 `englishEditionText`，站点可传入当前语言的标签。

### Editions

### EditionsOptions

### EditionsState

### EntityInput

### EntityType

具有内置语义的实体类型。提供方还可贡献其他小写类型。

### EntityVariant

### Entry

### EvaluationAnswers

### Evidence

### ExampleAsset

### ExampleControl

联机示例中读者可更改的一个属性及其初始值。

### ExampleControls

为示例提供的联机编辑环境，包含要渲染的组件模块和读者能修改的属性。

### ExampleDefinition

带版本的示例仍是普通模板内容，首屏可以使用可移植投影。

### ExampleGroupDefinition

### ExampleModule

### ExampleProjection

### ExampleProjectionInput

### ExampleVariant

### ExampleVariantDefinition

### ExampleVerification

请求生产端检查的声明，本身不包含验证器结果。

### ExampleVerificationSummary

验证器为某示例上下文变体记录的总状态、各项结果及运行时的确切软件版本。Site 会将它们传给负责显示的主题。

### ExternalReference

指向独立核验发布物的引用，含显式指定的目标版本请求。

### ExtractionSession

### FileChange

### FileSource

### FolderDefaults

### FolderMetadata

### Fragment

### FrontmatterSchema

### FrontmatterTarget

需要选择 schema 的页面，项目可以为不同栏目定义各自的字段。

### GeneratedImage

### GeneratedImageInput

### GenerationPlan

### GenerationRevision

### Identity

### ImpactReport

### ImpactSemantics

最小读取接口，`createSemanticReader` 和 `createSemanticLoader` 都符合。

### IndexTextCache

缓存派生的构建文本。为各构建器和编译器版本分别使用命名空间。

### IslandActivation

### IslandPreload

### IslandResource

### IslandResourceFile

### JsonSchema

操作契约使用的 JSON Schema 子集。校验只处理这些关键字，其他字段仅供说明。

### LocalizedText

所有语言共用的文本，或各语言使用自己的文本，例如 `{ "en": "Guides", "fr": "Guides pratiques" }`。

### Manifest

### MarkdownHeadingIndexes

手写 Markdown 的标题数，以及本序列中已渲染锚点的零基位置。

### MdxConstruct

### MetadataDefinition

### MetadataDiagnostic

### MetadataInput

### MetadataLayer

### MetadataSelector

### ModuleSource

### NativePageView

受信任的生产端模块。原生宿主按自己的 JSX 及服务端和客户端规则编译。

### NavigableDocument

导航所需的文档字段，编译文档和清单条目均符合该结构。

### Navigation

### NavigationDefinition

### NavigationGroup

### NavigationItem

### NavigationNode

导航树中的作用域，依次包含自己的页面和嵌套作用域，例如 `reference/pets` 归 `reference`。`active` 标记当前页面路径上的作用域。自身没有页面但有下级作用域时，仍会显示。

### NavigationOptions

只对文档分组一次，然后从分组计算各页的导航。站点会在每页渲染导航，逐页重新分组会使构建时间随文档数呈平方增长。

### NavigationPlacement

### NavigationTransform

### NavigationViewDefinition

### OgCardInput

### OgImageInput

### OgNode

### OgRenderAsset

### OgRenderInput

### OgRendererDefinition

### OgTemplateDefinition

### Operation

### OperationEffect

`read` 不改变项目来源或发布输出，`write` 可能改变，必须显式授权。

### OperationRequest

### OperationResponse

SDK、CLI 与 Agent 工具入口共用的稳定响应信封。领域结果位于 `result`。

### OperationState

操作所改变的状态。宿主状态是保存方案等私有记录。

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

### PackageModuleSource

### PackageSource

### PageDiscovery

### PageDiscoveryInput

### PageInput

### PageReference

页面所固定的实体，例如 `api:reference/getComponent`，以及编写该页面时所依据的实体修订版。

### PersistenceAdapter

### PersistenceAdapterContext

### PersistenceAdapterId

### PersistenceDiagnostic

### PersistenceLegacyKey

### PersistenceMigration

### PersistenceOptions

### PersistencePolicy

### PersistenceRuntime

### PersistenceRuntimeOptions

### PersistenceSnapshot

首次服务端和客户端渲染使用的已序列化且经过验证的偏好记录。

### PortableSchema

### ProjectContext

### ProjectionCache

### ProjectionLoss

某个投影目标无法表达的信息。`warning` 表示该目标会丢失读者需要的内容。`info` 表示有意简化，例如将交互示例以文字投影到 Markdown。

### Provenance

### ProviderAsset

### ProviderCache

由宿主管理的内存缓存，每个提供方 ID 最多保存一个输出。

### ProviderCacheEntry

### ProviderCacheStore

宿主可持久化声明的提供方输出。Core 在使用缓存命中前重新检查键。

### ProviderDeclaration

### ProviderDiagnostic

### ProviderDiscovery

### ProviderOutput

### ProviderOutputKind

### ProviderReceipt

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedContext

Site 宿主为受信任、直接操作 DOM 的内容显式发布的可序列化契约。

### PublishedNavigation

### PublishedPersistencePolicy

### ReadSource

### ReadingPreferences

### Redirect

指定站点旧 URL 及其新位置，可以是带可选片段的页面路由，也可以是绝对 URL。

### RegisteredDimension

### Relation

### RelationContribution

来源单独提供的关联边，不依附于任一端点；来源版本为确切版本。

### RelationInput

### RelationQuery

### RelationType

### RenderElement

### RenderKind

清理过的 Web 投影，仅在宿主具有服务端主题时保留。

### RenderSegment

### Resolution

确切匹配要求变体声明的每个维度都等于请求值。请求中多余维度会忽略，因此不依赖语言的实体在任意语言请求下都能解析。部分匹配不会作为回退返回。

### ResolveDocumentInclude

### ResolveMdxFact

### ResolvePackageInclude

### ResolvedFolderDefaults

### ResolvedMetadata

### ResourcePreview

### RetrievalDataset

### RetrievalQuestion

### RouteStyle

从项目的 `dimensions`、`urls` 和 `editions` 配置解析得到的版本 URL 形式。

- `order`：维度的出现顺序。默认先版本后语言，其余按字母顺序。
- `editions`：默认的 `"pairs"` 把维度名称和值放在作用域后，例如 `/cli/version/v2/locale/fr/install/`。`"values"` 只把值放在前面，例如 `/v2/fr/cli/install/`。
- `omit`：规范 URL 应省略的维度值，例如 `/v2/cli/install/` 对应 `{ locale: "en" }`。

### SchemaInput

### SchemaIssue

### SchemaOutput

### ScopeBreadcrumb

### ScopedDefaultOrigin

### SearchEntry

搜索索引中的一个章节版本。词项用加权次数表示，标题的权重高于正文。

### SearchIndex

### SearchQueryOptions

### SearchRecord

供自行分词和评分的搜索引擎使用的章节版本文本，例如静态搜索索引。与 `buildSearchIndex` 计入的内容一致，包括页面标题、章节标题、子标题、第一节中的页面描述及去掉代码块的章节正文。

### SearchResult

### Section

### SectionOverride

### SemanticContent

### SemanticDiagnostic

### SemanticDiff

### SemanticEntity

### SemanticIndex

### SemanticPointer

清单中指向分片式语义索引的指针。分片按主题编号，见 `shardKey`。

### SemanticShard

同一主题的实体及以这些实体为起点或终点的关联。出处每个分片只存一份，由位置引用，加载时派生变体和关联 ID。

### SocialImage

### SourceIndex

将源路径映射到其自身证据或出边证据提及该路径的实体变体。从语义索引派生，无需手工维护。

### SourceNavigationView

### SourceReference

### SourceRole

### SourceViewLink

来源适配器仅把已编排的链接和分组标签交给具备版本感知的发布器。

### StandardSchemaV1

Zod、Valibot、ArkType 等实现的 Standard Schema 接口（standardschema.dev）。Docs SDK 只依赖该接口，项目可继续使用已有验证库。

### Template

### TemplateConfig

### TemplateContract

### TemplateDefinition

### TraceOptions

### TraceStep

### Translation

### TranslationReport

### TranslationRow

与 Lenso Docs 翻译报告类似的单条译文状态。对默认语言中的原文，其他可用语言分别标为 `missing`、`untracked`（存在但没有声明依据的修订版）、`stale`（原文已改动）或 `current`。`revision` 是原文当前的编写修订版，复核后记作 `translatedFrom`。

### UrlPolicy

`urls` 设置控制版本 URL 的形式。各字段均可选，默认沿用成对样式。

- `editions`：默认的 `"pairs"` 将维度名及其值放在作用域之后，例如 `/cli/version/v2/locale/fr/install/`。`"values"` 按项目的 `dimensions` 顺序把值放在前面，例如 `/v2/fr/cli/install/`。配置 `dimensions: ["locale", "version"]` 时则为 `/fr/v2/cli/install/`。
- `omitDefaults`：规范 URL 省略 `editions.defaultVersion` 和 `editions.defaultLocale`，使默认版本的地址成为 `/cli/install/`。完整 URL 会重定向到该地址。省略这个设置时，完整 URL 为规范地址，短地址会重定向。
- `redirectPairs`：采用 values 样式时，将旧有的 pairs 样式地址及默认版本短地址重定向到新 URL。

### ValueBinding

### ValueEnvironment

### ValueObservation

### ValueProvider

### ValueReference

### ValueResult

### VariantChange

### ViewPlacement

由使用方应用选择的位置。嵌入位置可以省略路由。

### Widget

仅在 Web 中呈现的页面交互部件，例如 API 请求面板。Web 投影会附加空的 `<div data-docs-widget="name" data-docs-props="…">`，供 Web 宿主挂载。Markdown 保留片段文字，并记录一条 `info` 投影损失。

### analyzeImpact

说明一组文件修改波及哪些文档、章节和实体。从出处中列有改动文件的变体开始，沿 `derivedFrom` 反查哪些产物使用改动事实，沿 `contains` 反查包含改动部分的整体。按版本上下文匹配，使法语片段的变更不会误标英文页。报告为每篇文档列出原因。

### applyFolderDefaults

提供方的记录进入与手写页面共用的文档编译器时，应用目录元数据。

### auditReferenceCoverage

在同一版本中审计宿主选定的页面和独立来源清单，也会检查对已移除事实的引用。

### brokenLinks

检查没有指向发布产物的站点绝对链接。页面链接（以 `/` 结尾或无文件扩展名的路径）必须是页面或重定向。`/content/...` 下的 Markdown 链接必须指向已发布文件。传了 `files`（构建发布的静态文件）时，图片必须是其中一个文件，或是 `/assets/` 下的构建资源。传入打包后的实际资源路径可精确验证这些链接。下载文件或 `/robots.txt` 等可能由宿主管理，不在此检查。页面链接或页内 `#link` 的片段必须对应章节或标题锚点。重定向的片段不检查，因为目标可能是其他站点。查询字符串会忽略。

### buildNavigation

导航在各作用域内按初次出现的顺序列出文档实体，每个一次。链接选择与当前页共享最多维度值的版本，存在对应版本时保留读者的语言和软件版本。Reader 仍按确切上下文解析事实。当前文档有多个版本时，`editions` 会全部列出。

### buildSearchIndex

### buildSemanticIndex

### buildSourceIndex

### builtInContracts

### canonicalJson

用于修订版的稳定 JSON，与键顺序无关。

### checkContracts

对照语义索引检查契约。`only` 将只检查变化的运行限定到指定变体 ID。例外过期诊断也限定到变更目标。例外覆盖多个版本时，其状态还考虑所选范围外版本中符合条件的违规。配置有误时抛出异常。

### checkEditionRoutes

values 样式的版本 URL 以维度值开头。值不能与顶层作用域、保留目录（通过 `reserved` 指定）或其他维度的值产生歧义。首篇使用冲突值的页面会触发 `DOCS_PROJECT_INVALID`。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### cloneCompiledDocument

为独立调用方复制组合结果，保留解析确切 Markdown 所获的证据。

### closestSubheading

搜索结果指向与查询共有词最多的子标题。完整词计全分，至少四个字母的查询词匹配索引词前缀时计半分。没有共有词时无结果。

### compileNavigationViews

每个已发布版本的上下文中只展开受信任项目定义一次。只有数据跨越发布边界。

### componentFrameworks

### componentModules

各框架的 `web` 模块可采用的文件类型。加载项目时检查，Site 也会再次检查。

### componentProps

从字面量属性取得元素的属性值，包括字符串、裸属性（为 true）和花括号中的 JSON。需要执行代码的属性会被拒绝并报告所在行，其他属性会对照声明校验。

### componentRegistry

加载项目时一次性核对名称、属性和模块声明。

### contentPageFields

### contentScope

### contextBinding

共用的 Svelte 可读和 React 外部 store 绑定。所有写入由原始控制器验证。

### contextKey

### contractDiagnostic

### createAccessSession

请求拥有自己的会话。授权发生变化后，须创建新会话。

### createCompiler

### createContextStore

### createDimensionInspector

只读上下文检查也可供没有可变选择状态的固定宿主使用。

### createDocumentationEvents

Each host owns its subscriptions. Event data is limited to facts approved for that scope.

### createEditions

### createExtractionSession

同一份已捕获项目及授权。记录适配器和旧版事实提供方共用同一个提取队列。

### createGenerationCache

合并工作，同时避免一个调用方的取消影响另一调用方的结果。

### createManifest

### createManifestBuilder

只缓存最近一次成功清单的解析结果；每次构建都会重新映射锚点和章节标题。

### createNavigation

### createOperationClient

### createPersistenceRuntime

### createProjectionCache

在同一宿主的多次编译之间复用 Markdown 投影，保留最近使用的条目。

### createPublicationProjectionCatalog

标准静态发布器的交付契约。

### createReader

### createReferenceReader

### createSearch

对与上下文兼容的章节版本应用 BM25 排序（k1 1.2，b 0.75）。查询按 `queryTerms` 排序，因此语言中的功能词不计入。前缀匹配代替词干提取，同分按章节 ID 排序。

### createSearchRecordBuilder

复用上一次构建的 Markdown 文本提取结果。记录元数据始终从当前文档读取。

### createSemanticIndexBuilder

缓存已编译实体及其出边。当前图决定成员和目标有效性，移除生产方时不会残留它的实体或关联。

### createSemanticLoader

基于分片构建产物的读取运行时。仅加载请求实体所在的分片，追踪时也读取沿途实体分片。各分片包含某个主题的实体及相关联的全部关系。

### createSemanticReader

在完整的内存语义索引上运行读取层，无需构建工具链、文件系统或 DOM。

### createSemanticShardEncoder

保留一代编码分片，比较完整输入，包括传入关联和证据顺序。

### decodeArtifactInventory

解码供整目录验证和按需读取共用的 v1 产物清单。

### decodeSemanticShard

将序列化分片展开成实体和关联，恢复其中压缩保存的 ID 与出处。

### defaultDimensions

仿 Lenso Docs 的设置，按给定顺序在版本 URL 中先列出这些维度，其余按字母顺序。

### defaultEditionRedirects

默认版本可响应的其他 URL。版本号或语言为默认值时，也可通过省略该维度的 URL 进入，通常是重定向。使用 `omit` 时短 URL 为页面地址，完整 URL 反向重定向。使用 `pairs` 时，采用 values 路由的项目也会重定向各 pairs 样式旧地址。已属于页面或已声明重定向的 URL 仍保留原归属，可通过 `taken` 传入这些重定向的 `from` 路由。

### defineAccess

在宿主的会话解析器旁定义服务端策略，上下文由解析器推导。

### defineClaim

在语义事实的公开字段上检查区分类型的字面量预期。

### defineCollection

### defineComponent

### defineContext

### defineContextKey

### defineDerivedContext

### defineDerivedSection

### defineDimensions

声明项目维度。加载项目时解析并校验资源引用。

### defineDocument

### defineExample

### defineMeta

### defineMetadata

声明 SEO 默认值，可选传入发布上下文和文档选择器。

### defineNavigation

### defineOgRenderer

### defineOgTemplate

### defineOperation

原始 JSON Schema 使用处理器自身的类型。可移植 schema 会推断每次转换的两端。

### defineOutline

### definePersistenceAdapter

### defineTemplate

具名声明章节，可使用静态内容、回调或完整章节契约。

### defineTypedOperation

为通过 Standard Schema 声明两种 schema 的调用方提供的兼容入口。

### describeOperations

Agent 或 CLI 选择并调用操作所需的信息，仅包含契约。

### diffArtifacts

稳定路径，包括只有一个发布物包含的资源。

### diffSemanticIndexes

逐变体比较两个语义索引中的数据。修订号包含整份源文件的修订，文件一改就会影响它定义的全部实体，因此数据相等才准确反映事实或章节是否变化。`changedFiles` 列出变体变更前后出处中指出的改动文件。原因列表为空时，改动来自索引无法归因的代码，例如项目定义导入的辅助模块。

### dimensionContext

页面只公开其语义标识可见的有限键，沿用已有宿主授权。

### dimensionPersistenceBinding

寻址显式绑定到本维度语义选择的上下文键。

### discoverPages

从项目文件中按导航顺序发现 `directory`（如 `content/pages`）下的页面。先按各目录 `_meta.json` 排序，再按 `order` 和标题排列，其余目录在列出的位置之后。

### doc

### documentDimensions

条目、覆盖层或来源记录的声明共同贡献一份文档时，保留其编写来源。

### documentEntityId

### documentKey

### documentMarkdown

### documentMarkdownTitle

### documentParts

### documentationDiagnostics

### duplicateAnchors

同一个页面上重复出现的锚点，例如标题 slug 与章节 ID 相同。指向它的链接存在歧义。

### dynamicContent

### editSource

人工编辑以修改页面的项目文件，即该条目的来源文件，不指向包模板。

### editionChoiceText

### editionEntries

按 URL 样式规定的顺序排列版本维度，其余按字母顺序。

### editionLabel

### editionParts

与 UI SDK 基础部件类似的框架无关版本切换部件。各部件说明元素、属性（ARIA、`data-slot` 名称、用于样式的状态属性）和文字。Solid、React 或其他适配器均可渲染。链接及纯文本可在禁用 JavaScript 时使用。

- `root`：`data-slot="editions"`。
- `dimensions[]`：以维度名为可访问标签的 `nav`（`data-slot="edition-dimension"`、`data-dimension`），各值对应一个选项。可用时是链接，当前页带 `aria-current`，回退或进入版本首页时带 `data-via`。缺少版本时是带 `data-unavailable` 的纯文本。
- `list`：文档有多个版本时，列出全部组合（`data-slot="edition-list"`）。

### editionPolicy

检查 `editions` 导出，错误时返回 `DOCS_PROJECT_INVALID` 并指明字段。

### editionPrefix

values 样式的版本路径前缀，例如 `/fr/v2`。pairs 样式或所有值均省略时为空。该版本的页面、作用域根和首页都在此前缀下。

### editionRoute

文档版本 URL 按项目维度顺序，以路径段表示各维度和值，例如 `/cli/version/v2/locale/fr/install/`。无版本时使用 `/<scope>/<slug>/`。values 样式把值放在前面，例如 `/v2/fr/cli/install/`。`omit` 会省略默认值。

### encodeSemanticShards

按主题拆分索引，分片路径与内容均可用摘要核验。

### englishEditionText

### evaluateAnswers

独立于检索评分评估显式答案断言，无需执行网络或模型调用。

### evaluateRetrieval

确定性检索评估，检查预期章节是否在所请求版本的前 k 条结果中，以及引用的来源是否正确。无需模型判断。

### exampleModuleKey

加载器键标识可执行模块，独立于示例在文档中的显示标识。

### executeOperation

验证、授权、执行并记录一次操作。失败以信封中的结构化诊断返回，调用者均可按同一结构处理。修改状态的操作无论结果如何均报告给 `onAudit`。

### extendTemplate

原位替换指定名称的章节并追加新章节，使用与模板配置相同的排序规则。

### factPayload

语义变体和提供方输出回执共享的规范生产端字节。

### fromNavigation

使用导航视图中匹配角色且不附带条件的分组位置 ID。

### groupExamples

### hasPackageIslands

交付文档使用的项目软件包入口。

### hasValueToken

### hostRedirects

可供 Netlify 和 Cloudflare Pages 读取的 `_redirects` 文件，使旧 URL 返回真实的 301，而不是静态重定向页。每个旧地址列出带尾部斜杠和不带斜杠的两种形式。其他宿主将它当作普通文件，继续使用静态页面。

### indexSearchRecords

### inlineCode

逐字显示 `text` 的 Markdown 行内代码。外层连续反引号比内部任一组更长。文本以反引号开头或结尾时加空格，CommonMark 会从两边各去掉一个这样的空格。

### inspectMdx

无需编译即可列出文档的 MDX 结构，使用与编译相同的规则（见 `supported`）。`lineOffset` 补偿调用方删去的行，例如 frontmatter，使行号仍指向原始文件。

### interpolateValues

### isDocsError

从独立模块命名空间加载的项目模块可以使用此类的另一个副本。

### isDocumentationEventName

### isEntityId

### isPackageModuleSpecifier

### isProviderAssetPath

### isPublicationPath

发布物中的原始文件名都相对于宿主管理的同一个目录。URL 宿主会分别编码各路径段。

### islandPreloadPolicies

### languageName

语言使用自己的名称，例如 fr 显示为 “Français”。其他内容沿用原文。

### llmsFullText

站点的 `llms-full.txt` 按清单顺序将各页已发布的 Markdown 放进一个文件，供 Agent 一次读取。各页在 `---` 和 URL 后开始，并注明已有的版本，以便引用并区分语言或版本。`pages` 携带各页的已发布 Markdown，链接已应用站点挂载路径。

### llmsText

站点的 `llms.txt`（llmstxt.org）按清单顺序为各作用域列一节，链接到各页 Markdown，并附已有版本和描述，供 Agent 选择读取对象。`titles` 使用与站点导航相同的作用域名称。

### localeAlternates

页面语言替代链接指向同一文档中仅 `locale` 不同的版本。只有一种语言时不生成。搜索引擎用 `hreflang` 引导读者进入相应译文。

### localeDimension

Find the edition dimension that carries locale semantics, including older publications.

### localized

判断值是普通文本，还是以语言标签为键、为各语言提供的文本。

### localizedText

按语言解析文本，依次匹配地区标签、语言（如 `fr-CA` 使用 `fr`）、`fallback`（项目默认语言）及第一个给定值。普通字符串在所有语言中相同。

### localizedTitles

为某种语言解析出的章节及目录标题。

### markdown

### markdownAsMdx

将可移植 Markdown 投影序列化为字面量 MDX，避免将正文转换为表达式。

### markdownDependencies

用与投影共用的语法树发现依赖图的读取。代码默认视为字面量，显式启用 `docs-values` 后才解析值。

### markdownLinks

从语法树读取 Markdown 或 MDX 中的链接与定义，避免把代码内的文本误认成链接。包含语义卡片及媒体的目标，行号会补偿移除的 frontmatter。

### matchedRanges

查询词在显示文本中的位置，用排序后互不重叠的 `[start, end)` 偏移表示，以便高亮结果。匹配遵循排序方式：忽略功能词，camelCase 部分可以单独匹配，至少四个字母的查询词可标记较长匹配词的前缀，例如 “valid” 匹配 “validation” 的开头。

### matchesMetadataSelector

### materializeFumadocsConditions

为宿主声明的静态路由生成 Fumadocs 的 show 内容块。保留未知表达式供迁移诊断。

### mergeContentScope

### metadataDefinition

### metadataDocumentSourceStem

### metadataImageReferences

手写图片引用使用与其他发布资源相同的访问依赖。

### nav

### navigationChoiceIds

Placement IDs that have the declared role and a usable entry route in any visible edition.

### navigationPath

文档的首次编排位置为默认位置。保留了位置的宿主也可选择其他路径。

### nonPublicMetadata

### openPinnedReader

### operationDiagnostic

### outlineTree

按可见父项分组所选目录，无需文档本身或检查 DOM。

### outlineViews

### pageAnchors

页面所有锚点，包括章节、标题和已编写组件的锚点。

### pageBodyOffset

页面正文的 UTF-16 偏移。为源码编辑器保留原始 CRLF 及 frontmatter 字节。

### pageFields

Docs SDK 读取的 frontmatter 字段。其他字段保留在页面的 `meta` 中。

### pageOutline

同时支持编译文档（标题在产物上）和清单条目（标题在章节上）。

### parsePageFrontmatter

两条 `---` 之间的 YAML frontmatter，支持 Lenso Docs 和 Fumadocs 所使用的列表、嵌套对象及多行值。错误报告文件行号。

### parseValueReference

### planAccessView

为已有编译发布物准备依赖边界。将计划保存在可信的服务端存储中。

### portableSchema

为现有 Standard Schema 验证器附加可移植的线格式契约。

### prepareProviders

### projectExample

### projectionDiagnostic

### publicAccessView

无需调用上下文解析器或策略即可派生可安全构建的视图。

### publishedDimensionValueIds

获取发布视图中存在的稳定资源选项。

### queryTerms

查询中承载意义的分词，省略该语言的功能词。语言取自地区标签（`fr-CA` 用 `fr`）；没有语言时使用默认界面语言英语，语言没有内置列表时保留全部。查询全是功能词时仍保留它们，以便找到结果。

### readFolderMetadata

### readPage

读取一个页面文件。`path` 相对于页面目录，`source` 是文件的项目路径。

### readPublicationArtifacts

依次产生发布清单、其余已验证文件和确切的产物清单字节，最后一项作为完整复制的回执。

### readingContext

### redirectHtml

静态重定向页。适用于静态宿主，为忽略刷新指令的客户端保留普通链接，并排除出索引。

### relationId

转义端点 ID 中的分隔符，保留常见的易读形式。

### relationTypes

### removedRoutes

上一构建作为页面或重定向提供，而下一构建两种方式都不再提供的 URL。

### requestAccessView

构造 Reader 或任一投影前，针对本请求解析并应用授权一次。

### resolveContext

### resolveDocumentContext

选择兼容且最具体的发布选择器。无法比较的匹配仍为歧义。

### resolveMetadata

在生成爬虫和分享卡片元数据前，先计算统一的公开路由和索引视图。

### resolveOrder

### resolveRedirects

对照构建发布的路由验证重定向，将 `from` 规范化为带尾部斜杠的形式。重定向不得遮盖页面、重复 `from` 或指向构建未发布的路由。

### resolveTemplateDefinition

提供由约定发现的定义的标识及出处。

### resolveValue

### routeStyle

编译器、重定向和检查共用的路由样式，源自 `dimensions`、`urls` 与 `editions` 设置。

### runProviders

以同一个宿主来源读取器运行与页面无关的提供方，本次运行中每份来源仅捕获一次。

### schema

### scopeBreadcrumbs

使用与导航相同的标签和路由，从外到内读取当前作用域路径。

### scopeLabel

### scopeRootRedirects

作用域 URL（例如 `/components/` 或 `/reference/api/`）打开导航中的首篇页面，与顶栏和面包屑的入口一致。有默认版本时选择该版本。在 values 样式下，每个语言前缀同理，例如 `/fr/components/` 打开法语版；`/fr/` 打开该版本的首个栏目。已由页面或其他重定向占用的 URL 保持归属，可通过 `taken` 传入重定向的 `from` 路由。

### scopedContext

应用导航位置的偏好，不扩张组件的读写授权。

### searchRecords

### sectionEntityId

### sectionMarkdown

### segmentSearchText

在搜索引擎构建或查询索引前，为中日韩正文插入词边界。

### selectNavigationView

### selectSourceView

### semanticComponents

内容可直接使用的内置语义组件，无需导入。

### semanticOutline

验证并选择规范目录中的条目。父项隐藏时将子项提升。

### shardKey

实体所属主题是去掉类型前缀和 `#` 片段后的 ID。文档与其章节、组件与其属性分别共用主题，这样大部分问题只需读取一个分片。

### sharedPageContext

规范路由维度决定文档版本。公开的 `pm` 偏好决定其他页面上的安装示例。

### sortDocumentationDiagnostics

### source

### splitSearchIndex

站点有至少两种语言时，每种语言分别建索引，保留它自己的条目和无语言的条目。这就是以该语言搜索可能返回的范围。语言数不足时返回空。

### tokenize

将任何文字系统中字母和数字组成的词转为小写。camelCase 标识也会拆词，例如 `defaultOpen` 能匹配 “defaultopen” 和 “open”。中日韩单字仍可搜索。

### translationReport

报告项目应提供的所有译文。语言取自 `policy.locales`，或回退到该作用域发布的语言。可用 `scope`（含嵌套作用域）、`locale` 和 `version` 筛选。

### urlPolicy

根据版本策略检查 `urls` 导出，错误时返回 `DOCS_PROJECT_INVALID` 并指明字段。

### validateConfig

### validateFrontmatter

校验整页 frontmatter，并返回 `meta`，其中包括 Docs SDK 自身不读取的已验证字段，适用默认值和转换。Docs SDK 读取的字段（标题、描述、顺序等）保留各自的检查和值，schema 仍可要求或约束这些字段。问题以 `DOCS_PAGE_INVALID` 报告字段及行号。

### validateSchema

### value

### valueToken

### variantId

### webExampleVariants
