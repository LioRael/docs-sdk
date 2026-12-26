---
description: "通过编译诊断定位无效输入、过期方案和投影中缺失的内容。"
---

# 诊断构建失败

先查看失败命令报告的第一处错误。用下表查找诊断码，再根据报错定位文件、实体、字段或操作。`docs diagnostics --json` 可供编辑器和 Agent 读取。报告问题时，保留诊断码、源文件、行号和文档标识。比较或审查发布物时，保留独立验证过的基线。

要查看当前 CLI 版本的修复方法，请运行 `docs error DOCS_VALUE_CYCLE`。也可以用引号括起包含多个错误码的诊断消息。命令在本地查询，不执行项目代码。为避免把敏感信息保存到 shell 历史记录中，建议只粘贴错误码。加上 `--json` 可读取版本、匹配结果和未识别的错误码。

[查看循环引用示例](/zh-CN/reference/errors/access-context/#docs-value-cycle)，或[为自己的产品发布错误参考](/zh-CN/reference/diagnostics/#publish-error-reference)。

## 项目、发现与配置 [#project-configuration]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/project-configuration/)。

| 诊断码                     | 原因与修复方式                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_DEV_CONFIG`          | DevTools 无法更新本地配置。检查 `docs.config.ts` 中报错的值，动态组装的配置请在源码编辑器中修改。                               |
| `DOCS_DISCOVERY_METADATA`  | 发现规则或元数据模块没有描述有效的已捕获资源。检查描述符数组、源文件和所拥有的模块路径。                                        |
| `DOCS_DISCOVERY_PATTERN`   | 资源发现模式包含无效或重复的捕获组。使用项目相对模式，确保捕获名称唯一。                                                        |
| `DOCS_DISCOVERY_ROOT`      | 发现根目录隐藏或位于项目外部。选择项目内可见的相对目录。                                                                        |
| `DOCS_MARKDOWN_PARSER`     | 实验性构建解析器无法加载，或选项无效。取消设置 `DOCS_SDK_MARKDOWN_PARSER` 以恢复默认解析器，或安装诊断提示的 Sätteri 精确版本。 |
| `DOCS_NEW_PATH`            | 新页面路径超出内容发现范围或与已有资源冲突。使用可发现的内容相对路径重新预览。                                                  |
| `DOCS_NEW_TITLE`           | 生成页面的标题为空、包含多行或不适合作为标题。提供一行标题文本。                                                                |
| `DOCS_PROJECT_CODE_DENIED` | 此操作会在禁止执行项目代码的配置中加载或运行项目代码。保留只读模式，或审查项目后明确启用执行。                                  |
| `DOCS_PROJECT_INVALID`     | 项目配置、维度或组件声明不一致。根据适用的配置 schema 检查诊断所报条目。                                                        |
| `DOCS_RESOURCE_CONFLICT`   | 同一作用域中的同名 Value 或配套资源只保留一个。把另一个定义移到不同作用域，或移除重复定义。                                     |
| `DOCS_RESOURCE_INVALID`    | 资源声明、视图或派生缺少必需的 ID、选择器或来源。修正声明后再选择变体。                                                         |
| `DOCS_RESOURCE_UNKNOWN`    | 找不到资源提供方或请求的 ID。登记所属提供方并查询已有资源标识。                                                                 |
| `DOCS_RUN_DIRECTORY`       | 执行工作区不是合适的本地私有目录。选择由项目拥有且不会对外提供的运行目录。                                                      |
| `DOCS_SIDEBAR_AUTHORED`    | 为保留现有导航规则，DevTools 无法直接调整此侧栏的顺序。请编辑对应的导航文件或 `docs.config.ts` 中的侧栏定义。                   |
| `DOCS_SITE_INVALID`        | Site 配置、生成资源或宿主挂载无效或相冲突。检查所报字段，对齐 Site URL、Vite base 和保留路由。                                  |
| `DOCS_SNAPSHOT_INPUT`      | 项目代码尝试读取捕获范围外的文件，或声明了无效路径。将符合要求的文件加入发现范围或 docs.inputs.json。                           |
| `DOCS_SNAPSHOT_MISSING`    | 基线构建缺少项目快照或依赖记录。重新构建，或恢复匹配的保留发布物。                                                              |
| `DOCS_WORKBENCH_SOURCE`    | 请求的 Workbench 操作没有可编辑的本地所属来源。选择本地 Markdown、MDX 或手写文档 JSON。                                         |

> `DOCS_SITE_INVALID` 部署到 `/manual/` 时，同时检查公开路径和 Vite 的 base。重新构建后，在该前缀下打开一个嵌套路由。

## 访问、Context 与偏好 [#access-context]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/access-context/)。

| 诊断码                             | 原因与修复方式                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `DOCS_ACCESS_DELIVERY`             | 当前输出会泄露受限内容或无法加载访问定义。使用请求授权的服务端发布物，或只导出允许公开的投影。          |
| `DOCS_ACCESS_INVALID`              | 访问规则、策略名或会话视图配置无效。对照服务端已启用的访问定义检查诊断位置。                            |
| `DOCS_ACCESS_UNSUPPORTED`          | 限制应用于不支持的嵌套块或目标。改为限制拥有该内容的小节、片段或回调。                                  |
| `DOCS_CONTEXT_BATCH_SIZE`          | Context 批处理的请求数不在 1 到 64 之间。拆分批次并保留与原查询的对应关系。                             |
| `DOCS_CONTEXT_CONTENT_INVALID`     | ContextContent 的选择器无效、发布组合过多，或访问模式不兼容。缩小选择范围，并为该投影使用公开输入。     |
| `DOCS_CONTEXT_DIRECTORY`           | 指定的消费者在项目之外。从实际导入方工作区运行，或指定项目内的消费者目录。                              |
| `DOCS_CONTEXT_INVALID`             | Context 键、值或默认选项违反了声明。检查编译契约中的键、允许选项和默认值。                              |
| `DOCS_CONTEXT_PAGE`                | 请求的页面既不是有效的 Site URL，也不是绝对发布路由。改用已发布路由或目标页面实际 URL。                 |
| `DOCS_CONTEXT_READ_ONLY`           | Context 值在此作用域被锁定。确实需要允许写入时，修改拥有该值的作用域或宿主配置。                        |
| `DOCS_CONTEXT_REMOTE`              | 当前请求试图通过远程 Site 查询已安装包或集成指南。请在本地消费项目中执行查询。                          |
| `DOCS_CONTEXT_SCOPE`               | 带引号的作用域、键或局部变体边界格式错误。修正诊断范围指向的声明字段。                                  |
| `DOCS_CONTEXT_UNAUTHORIZED`        | Context 消费方缺少授权。声明该键，并仅为需要读取或写入的组件授予对应权限。                              |
| `DOCS_CONTEXT_UNAVAILABLE`         | 无法选择请求的版本、维度或选项。查看可用版本，使用受支持的值或显式后备策略。                            |
| `DOCS_DIMENSION_CONFLICT`          | 同一逻辑作用域或语言角色的维度声明冲突。保留一份生效定义，并对齐继承声明。                              |
| `DOCS_DIMENSION_CONDITION_INVALID` | 条件引用了未声明的维度、未声明的选项，或超出当前作用域的维度。检查维度和值的 ID、依赖方向及表达式语法。 |
| `DOCS_DIMENSION_VALUES_INVALID`    | 静态或派生维度得出了无效值。检查声明或导航来源中所报的键，确认它会产生受支持的选项。                    |
| `DOCS_PAGE_AVAILABILITY_INVALID`   | 页面可用性映射引用了未声明或不兼容的偏好值。使用已发布维度声明中的值。                                  |
| `DOCS_TABS_BUDGET`                 | 绑定内容回调生成的投影过多。减少选项数，或拆分彼此独立的变体组合。                                      |
| `DOCS_TABS_INVALID`                | 绑定标签页的选项缺失、重复或未在 Context 键中声明。使用该键允许且各不相同的带标签值。                   |
| `DOCS_VALUE_BINDING`               | 表达式尝试绑定缺失、不兼容或不可写的 Context 键。绑定声明为可写的键，并给消费方提供必要权限。           |
| `DOCS_VALUE_BUDGET`                | 值计算超过依赖深度或读取上限。减少依赖读取，或简化嵌套计算。                                            |
| `DOCS_VALUE_COMPUTE`               | 已注册的值计算失败。检查底层错误，并确认声明的输入和权限。                                              |
| `DOCS_VALUE_CYCLE`                 | 值计算依赖形成循环。切断报告中的依赖链，再尝试求值。                                                    |
| `DOCS_VALUE_MISSING`               | 请求的 Context 中没有该值、计算或事实。声明相应条目，或选择可以解析它的上下文。                         |
| `DOCS_VALUE_REFERENCE`             | 原生值表达式或引用格式错误。检查诊断位置的带类型引用、键和选择语法。                                    |
| `DOCS_VALUE_TYPE`                  | 解析出的值类型不兼容，例如文本位置得到对象。选择标量字段，或使用支持实际值的渲染器。                    |

> `DOCS_VALUE_CYCLE` 如果 `title` 引用了 `label`，而 `label` 又引用了 `title`，请将其中一项设为字面量，再运行 `docs validate` 检查其余引用。

## 页面、内容与模板 [#authoring]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/authoring/)。

| 诊断码                           | 原因与修复方式                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `DOCS_ANCHOR_DUPLICATE`          | 两个标题、块或渲染结果使用了同一锚点。改用唯一 ID，并更新链接。                          |
| `DOCS_BLOCK_SCHEMA`              | 结构化块未通过登记的 schema。改正源 JSON 或结构化文档中所报的块类型或字段。              |
| `DOCS_COMPONENT_INVALID`         | 内容组件或打包 island 的声明或模块路径无效。检查公开入口、项目相对路径和宿主框架。       |
| `DOCS_COMPONENT_PROJECTION`      | 组件在当前位置无法生成可用投影。提供可移植内容，并在支持该块级或行内渲染的位置使用。     |
| `DOCS_COMPONENT_PROPS`           | 内容组件收到缺失或无效的 props。对照组件声明的字面量属性检查所报字段。                   |
| `DOCS_CONTENT_ARGUMENT`          | 结构化内容参数未知、缺少必填值或类型不匹配。核对引用片段声明的参数。                     |
| `DOCS_CONTENT_BLOCK`             | 结构化块未知，或目标端缺少可用的投影类型。登记块类型或提供必需的后备内容。               |
| `DOCS_CONTENT_BLOCK_SOURCE`      | 内容块的投影规则不允许在该位置使用这份来源。将块移到允许的位置，或审查并更新投影策略。   |
| `DOCS_CONTENT_CYCLE`             | 内容通过引用链包含自身。在所报引用链中去掉一条边，或改为链接到共享内容。                 |
| `DOCS_CONTENT_INVALID`           | 内容树、实体或块的结构有误。根据对应 schema 核对诊断中的 ID 或字段。                     |
| `DOCS_CONTENT_JSON`              | 原生文档 JSON 解析或验证失败。修复所报字段、块或行，并保持块 ID 唯一。                   |
| `DOCS_CONTENT_MARK`              | 文本标记无效，例如链接投影嵌在另一个链接中。展开链接结构，或改用允许的行内标记。         |
| `DOCS_CONTENT_PIN`               | 引用事实与预期修订版不再一致。审查解析到的事实及来源后再更新固定值。                     |
| `DOCS_CONTENT_PLACEMENT`         | 内容放置无法解析目标或输出链接。确保视图能解析请求的文档和目标。                         |
| `DOCS_CONTENT_REFERENCE`         | 内容引用 ID 无效、参数不受支持，或宿主没有可用的解析器。检查引用语法及宿主是否公开目标。 |
| `DOCS_CONTENT_SELECTOR`          | 字段选择器没有指向可用的标量或受支持的属性。检查事实的结构，修正选择器。                 |
| `DOCS_CONTENT_SLOT`              | 组合插槽的绑定无效或冲突。检查插槽名，以及宿主传入的放置或 overlay。                     |
| `DOCS_DOCUMENT_DUPLICATE`        | 两个文档使用了同一版本身份或路由。修正作用域、ID 或声明的维度，或移除意外重复项。        |
| `DOCS_EDIT_BUSY`                 | 该编辑会话正在提交。等待提交完成后再修改工作副本或重新提交。                             |
| `DOCS_EDIT_INVALID`              | 补丁、块定位或预期源文本与草稿不符。读取当前块，并重新生成需要审查的补丁。               |
| `DOCS_FRAGMENT_HEADING`          | 引用片段会破坏标题层级或超过六级。调整片段标题，或在更浅的层级引用。                     |
| `DOCS_OUTLINE_DEPTH`             | 页内目录深度范围超出 1 至 6 级，或顺序颠倒。提供有效的闭区间。                           |
| `DOCS_OUTLINE_INVALID`           | 目录策略的类型列表、分组或值不受支持。按受支持的视图结构修正声明。                       |
| `DOCS_OUTLINE_UNKNOWN`           | 页面或文件夹引用了未登记的目录视图。声明视图资源或改用已有名称。                         |
| `DOCS_OVERLAY_INVALID`           | 手写 overlay 结构错误或与完整替换冲突。核对目标版本和补丁 schema，并只保留一种手写覆盖。 |
| `DOCS_OVERLAY_ORPHAN`            | 找不到 overlay 所对应的生成目标。恢复所属集合条目、调整目标或移除孤立 overlay。          |
| `DOCS_OVERLAY_STALE`             | 固定的生成文档修订版或指定字段原值已变化。先复核受影响内容，再更新对应的固定值。         |
| `DOCS_PAGE_INVALID`              | 页面输入或 frontmatter 不符合项目约束。修复所属源资源中的所报字段。                      |
| `DOCS_PROJECTION_LOSS`           | 渲染目标省略或简化了部分源内容。核对功能和严重级别，会导致信息损失时提供更完整的投影。   |
| `DOCS_PROJECTION_MISSING`        | MDX 组件或示例缺少必需输出的投影。登记可移植后备内容，或在构建中启用所需渲染器。         |
| `DOCS_REQUIRED_SECTION_EMPTY`    | 模板的必填小节未生成内容。补充所需的小节数据，或审查模板的必填设置。                     |
| `DOCS_SCAFFOLD_MDX`              | 导入或生成的 HTML 片段缺少手写 MDX 投影。提供受支持的 MDX 投影和可移植后备内容。         |
| `DOCS_SCAFFOLD_SOURCE`           | 来源脚手架无法保留确切生成版本，或版本已有手写替换。选中生成版本并审查冲突来源。         |
| `DOCS_SECTION_DUPLICATE`         | 模板或文档重复定义了同一小节 ID。每个 ID 只保留一份定义，并维护原有公开引用。            |
| `DOCS_SECTION_UNKNOWN`           | 请求的小节 ID 不存在于该文档版本。查看生成的小节列表，并只更新有效目标。                 |
| `DOCS_TEMPLATE_CURSOR`           | 模板检查游标不再匹配查询或当前修订版。重新检查。                                         |
| `DOCS_TEMPLATE_GENERATION`       | 模板小节生成或验证失败。重建前检查所报模板、选择的输入和具体小节。                       |
| `DOCS_TEMPLATE_INVALID_CONFIG`   | 模板配置、继承链或 widget 声明有误。解决重复继承并核对需要的定义和值。                   |
| `DOCS_TEMPLATE_OPERATION_DENIED` | 模板绑定不允许该修改。使用受支持的操作，或直接编辑所属来源。                             |
| `DOCS_TEMPLATE_SOURCE_ONLY`      | 该模板没有可编辑的 JSON 绑定。修改其源定义，或先添加确有需要的绑定。                     |
| `DOCS_TEMPLATE_UNKNOWN`          | 未发现请求的模板或其基础模板。将资源放在发现范围内、显式登记或修正请求 ID。              |

> `DOCS_ANCHOR_DUPLICATE` 如果两个标题都以 `[#setup]` 结尾，可将第二个改为 `[#server-setup]`，并更新指向该标题的链接。

> `DOCS_DOCUMENT_DUPLICATE` 检查手写页面和生成的记录是否都使用英文版的 `guide/install`。如果记录描述的是另一项任务，请为它设置独立 ID。

## 来源、提供方与扩展 [#source-providers]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/source-providers/)。

| 诊断码                        | 原因与修复方式                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `DOCS_ASSET_INVALID`          | 本地或远程素材未通过路径、来源、媒体、大小或摘要检查。修复所报资源或其声明的策略后重新捕获。                    |
| `DOCS_CMS_SOURCE`             | CMS 快照形状与适配器不匹配。检查所报字段，并捕获适配器需要的导出、块或条目格式。                                |
| `DOCS_EXTENSION_CONFLICT`     | 先核对已安装的 Core 版本与扩展的 `sdk` 范围。检查 ID、类型和操作影响是否冲突。移除重复启用项或分配不同标识。    |
| `DOCS_EXTENSION_INVALID`      | 扩展声明或贡献无效。检查其带版本的定义以及所报资源或组件字段。                                                  |
| `DOCS_EXTENSION_LOAD`         | 已启用扩展的入口无法导入。安装目标包版本，并核对配置的公开导出。                                                |
| `DOCS_EXTENSION_SCHEMA`       | 扩展的 Standard Schema 或验证结果无效。检查 schema 实现和所报字段及问题。                                       |
| `DOCS_EXTENSION_SKILL`        | Skill 引用与已启用扩展或安装产物不匹配。选定一个已启用扩展，并核对声明的 Skill 路径和包。                       |
| `DOCS_EXTENSION_UNKNOWN`      | 引用的实体、钩子或扩展贡献不可用。启用其所属扩展，或修正声明的标识符。                                          |
| `DOCS_GIT_SOURCE`             | Git 来源缺失、未固定或无法恢复。确认登记的仓库、ref、目录和锁文件后再恢复。                                     |
| `DOCS_HTTP_SOURCE`            | HTTP 来源的声明、响应或挂载无效。重新同步前检查捕获设置、授权来源、修订版和目标。                               |
| `DOCS_NOTION_SOURCE`          | Notion 捕获的 ID、响应或数据格式无效。核对来源声明，并重新捕获目标页面或数据库。                                |
| `DOCS_REGISTRY_PIN`           | 已安装的注册表资源与审查过的绑定不同。审查已安装条目，在重建前更新固定绑定。                                    |
| `DOCS_REGISTRY_RESOURCE`      | 请求的注册表条目未知、不兼容或无效。检查注册表、资源 ID 和对应的已安装依赖。                                    |
| `DOCS_SKILL_CONFLICT`         | 两个 Skill 或参考文件发布到同一路由。为一个来源设置 `namespace`，排除一个 Skill，或重命名参考文件。             |
| `DOCS_SKILL_LICENSE`          | Git Skill 未声明许可，也无 `LICENSE` 或 `COPYING`。确认上游允许转载后，在来源条目设置 `license`。               |
| `DOCS_SKILL_LINK`             | 相对链接离开 Skill 目录或指向缺失、隐藏、过大的文件，页面只显示文本。改为链接 Skill 内文件或完整 URL。          |
| `DOCS_HOSTED_PAGE_URL`        | 提供站点相对路径，或不包含凭据的 HTTPS 绝对 URL。                                                               |
| `DOCS_HOSTED_PAGE_PROJECTION` | 为托管页面的可移植投影提供一个已捕获的 Markdown 文件，扩展名为 `.md`。                                          |
| `DOCS_SOURCE_INPUT`           | Source 读取了未声明的输入。将已捕获的路径加入输入声明，或修改读取逻辑。                                         |
| `DOCS_SOURCE_DECLARATION`     | 声明互不重复且受支持的输出种类，并检查输出事实与声明的实体类型相符。                                            |
| `DOCS_SOURCE_SELECTION`       | 只确认宿主传入的精确谓词，并检查返回的每条记录都满足该谓词。                                                    |
| `DOCS_SOURCE_ASSET`           | 为每项资产使用唯一的项目相对路径并提供字节。解决 Source 和 View 之间的路径冲突。                                |
| `DOCS_SOURCE_CANCELLED`       | 来源读取、提取或同步已取消。用有效请求重启，在新捕获成功前保留上一份已验证快照。                                |
| `DOCS_SOURCE_CONFLICT`        | Source 记录、视图或关联在字段、身份或基数上冲突。检查适配器输入和匹配维度。                                     |
| `DOCS_SOURCE_CYCLE`           | 检查报告中的 Source 依赖链，移除成环依赖或提取共享输入。                                                        |
| `DOCS_SOURCE_INVALID`         | 捕获来源或适配器结果的格式无效。修复所报位置的数据格式、声明或记录，必要时重新捕获。                            |
| `DOCS_ROUTE_PARAMETERS`       | 检查对应参数的 _meta 声明、祖先参数键和 Source 记录。使用唯一且适合 URL 路径的键和 slug，并保证列表有限。       |
| `DOCS_SOURCE_MISSING`         | 检查捕获和发现规则，或启用所属的 Source。                                                                       |
| `DOCS_SOURCE_PERMISSION`      | 适配器请求了明确授权之外的输入。缩小读取范围，或仅在生产端授予所需路径、来源或数据库。                          |
| `DOCS_SOURCE_REFERENCE`       | 声明的来源引用格式无效，或指向不允许的路径或导出。使用有效捕获路径和受支持的公开导出。                          |
| `DOCS_SOURCE_SECRET`          | Source 请求了名称无效的机密，或从不具备机密读取权限的宿主请求。请在获授权的生产端声明，并使用要求的环境变量名。 |
| `DOCS_SOURCE_SECRET_MISSING`  | 必需的生产端环境变量未设置。在获授权的进程环境中提供，并避免写入任何发布文件。                                  |
| `DOCS_STORYBOOK_ENTRY`        | 请求的 Storybook 条目缺失或元数据无效。检查捕获索引中的条目 ID 和类型。                                         |
| `DOCS_STORYBOOK_INDEX`        | 捕获的 Storybook 索引不符合支持的 v4 或 v5 格式。导出包含条目的构建索引并重新捕获。                             |
| `DOCS_STORYBOOK_URL`          | 配置的 Storybook 根地址无效。使用相应 Storybook 构建已部署目录的绝对 HTTP(S) 地址。                             |
| `DOCS_TOKEN_SOURCE`           | 捕获的设计 token 来源不符合适配器的结构或引用约束。修复所报 token 路径及其值或别名。                            |

> `DOCS_SOURCE_INVALID` 如果 JSON 记录无效，请打开诊断中的源文件，按适配器 schema 检查所报字段，再重新生成页面。

## Schema 与 TypeScript 提取 [#schema-types]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/schema-types/)。

| 诊断码                      | 原因与修复方式                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| `DOCS_API_SOURCE`           | schema 参考定义缺少有效的文档 ID。为资源指定稳定的 ID，并检查诊断字段。                            |
| `DOCS_ASYNCAPI_SCHEMA`      | 捕获的 AsyncAPI 3 文件或频道结构引用无效。验证 YAML/JSON，并确保操作引用的频道可在同一文件中解析。 |
| `DOCS_GRAPHQL_SCHEMA`       | 捕获的 GraphQL SDL 有语法错误或不完整。验证本地 schema，并包含所有被引用的命名类型定义。           |
| `DOCS_OPENAPI_INVALID`      | 捕获的 OpenAPI 文件或字段不符合其声明版本。验证规范文件，并检查诊断中的操作或 schema 路径。        |
| `DOCS_OPENAPI_REF`          | 引用指向捕获范围之外、片段无效或组件不存在。修正声明文件中的相对路径和 JSON Pointer。              |
| `DOCS_TWOSLASH`             | 代码示例无法检查或 TypeScript 注解无效。查看 TypeScript 问题，调整导入、编译设置或预期诊断。       |
| `DOCS_TYPESCRIPT_CONFIG`    | 提取器或示例编译器无法读取有效的 TypeScript 配置。修正定位到的 tsconfig 选项或引用。               |
| `DOCS_TYPESCRIPT_ENTRY`     | 请求的源文件或包入口无法解析 TypeScript 声明。安装目标包，并选择公开类型的入口。                   |
| `DOCS_TYPESCRIPT_REFERENCE` | 生成的参考文档指定了该入口无法提供的导出。按消费者的模块解析方式核对已安装子路径和所选符号。       |

> `DOCS_OPENAPI_REF` 如果找不到 `#/components/schemas/Order`，请在引用的文件中检查 `components.schemas` 下键名的拼写和大小写。

## 派生、示例与构建配置 [#derivations-examples]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/derivations-examples/)。

| 诊断码                                 | 原因与修复方式                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| `DOCS_BUILD_PROFILE_AMBIGUOUS`         | 多个构建配置匹配同一资源变体。缩小上下文匹配范围，或明确指定优先级。                         |
| `DOCS_BUILD_PROFILE_INPUT`             | 构建配置请求了捕获范围以外的文件。声明已捕获的项目相对源文件或环境输入。                     |
| `DOCS_BUILD_PROFILE_OUTPUT`            | 构建配置返回了无效、重复或缺失的产物路径。验证资源名，确保入口及依赖均存在于输出中。         |
| `DOCS_DERIVATION_AMBIGUOUS`            | 多个来源版本匹配所请求的派生关系。明确来源维度，或消除重复匹配的来源。                       |
| `DOCS_DERIVATION_CANCELLED`            | 派生任务在产生有效候选结果前被取消。用有效请求和当前输入重新执行。                           |
| `DOCS_DERIVATION_CONFLICT`             | 派生记录或步骤在来源、目标或生成产物上发生冲突。查看诊断并消除冲突的定义。                   |
| `DOCS_DERIVATION_CURSOR`               | 派生报告的分页游标已失效。使用目标筛选条件重新开始，并使用新返回的游标。                     |
| `DOCS_DERIVATION_CYCLE`                | 来源和目标依赖形成环。沿报告路径删除或改写一条依赖。                                         |
| `DOCS_DERIVATION_FAILED`               | 派生步骤或其验证失败。检查定位到的步骤、输入和底层错误，然后重新生成计划。                   |
| `DOCS_DERIVATION_INVALID`              | 派生选择器、来源引用或步骤声明无效。提供受支持的文档或事实引用、有效的 Context 或步骤选项。  |
| `DOCS_DERIVATION_LOCK`                 | 确认文件不符合支持的锁文件格式。恢复最后一个有效文件，或通过审查确认流程重新生成。           |
| `DOCS_DERIVATION_MIGRATION`            | 旧发布物或回执无法提供历史来源确认。传入完整且已验证的旧语义发布物，并在安装前验证候选结果。 |
| `DOCS_DERIVATION_REVIEW`               | 确认令牌格式错误或与已审查范围不一致。使用目标文档和 Context 筛选条件生成新计划。            |
| `DOCS_DERIVATION_SOURCE_MISSING`       | 所选上下文中没有请求的派生来源。恢复来源版本、选择现有版本，或明确目标独立维护。             |
| `DOCS_DERIVATION_STALE`                | 输入、来源修订版或生成契约在审查后发生变化。核对新输入，并重新生成和审查计划。               |
| `DOCS_EXAMPLE_AMBIGUOUS`               | 多个示例变体或后备实例匹配同一请求。缩小选择器范围，或只声明一个后备实例。                   |
| `DOCS_EXAMPLE_DISCOVERY`               | 发现到的示例元数据无效，或来源超出允许范围。修正描述符或项目相对源路径。                     |
| `DOCS_EXAMPLE_EVIDENCE`                | 示例验证或快照产物格式错误或缺失。检查所报产物，并重新运行声明的检查。                       |
| `DOCS_EXAMPLE_INPUT_CHANGED`           | 验证运行期间有输入发生变化。从同一稳定快照重新构建并验证。                                   |
| `DOCS_EXAMPLE_INVALID`                 | 示例引用、登记或挂载选项无效。检查 ID、所选 Context 和示例声明。                             |
| `DOCS_EXAMPLE_PERMISSION`              | 示例验证需要执行项目代码，但当前未获允许。审查项目后，只为可信示例使用 --allow-execute。     |
| `DOCS_EXAMPLE_PUBLICATION_STALE`       | 渲染示例检查需要当前发布物。用相同源重新构建后再次验证。                                     |
| `DOCS_EXAMPLE_UNVERIFIED`              | 请求的示例没有适用的验证检查。先为该示例及变体声明检查，再请求验证结果。                     |
| `DOCS_EXAMPLE_VERIFICATION_MISSING`    | 某个声明的检查没有回执。运行示例验证并发布产生的证据。                                       |
| `DOCS_EXAMPLE_VERIFICATION_STALE`      | 验证后示例、环境或所选输入已变化。对即将发布的构建重新运行检查。                             |
| `DOCS_EXAMPLE_VERIFICATION_UNDECLARED` | 现有回执已找不到当前声明。恢复应有的声明并重验，或清理过时证据。                             |
| `DOCS_EXAMPLE_VERIFICATION_UNVERIFIED` | 该回执无法证明示例通过验证。检查所报变体和检查结果，修复后重跑。                             |

> `DOCS_DERIVATION_STALE` 运行 `docs derivations --status stale --json`，对照新源文档检查译文后再生成确认方案。

## 语义数据、导航与契约 [#semantic-diagnostics]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/semantic-diagnostics/)。

| 诊断码                       | 原因与修复方式                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| `DOCS_CHECK_CURSOR`          | 契约检查游标与本次检查或快照不匹配。重新开始相同的检查以取得新游标。                     |
| `DOCS_CONTRACT_CONFIG`       | 契约规则、例外或声明断言格式错误。检查实体 ID、选择器、严重级别和声明值。                |
| `DOCS_CONTRACT_FAILED`       | 已发布事实或文档未通过声明的契约。沿诊断证据修复所属输入，或审查确有理由的例外。         |
| `DOCS_ENTITY_CONFLICT`       | 提供方或文档对同一实体变体输出了冲突数据。为各事实分配不同的身份，或对齐来源。           |
| `DOCS_ENTITY_CURSOR`         | 实体游标无效，或属于另一查询或修订版。使用目标类型和上下文重新查询。                     |
| `DOCS_ENTITY_INVALID_ID`     | 实体 ID 缺少要求的类型前缀或稳定路径。修正产生事实的定义及引用。                         |
| `DOCS_ENTITY_SCHEMA`         | 实体未通过已登记 schema。改正提供方数据中的所报字段，或有意更新 schema。                 |
| `DOCS_HEADING_INDEX_MISSING` | 固定的发布物缺少所需的标题索引。使用记录标题的编译器重新构建，或读取现有完整小节。       |
| `DOCS_IMPACT_CURSOR`         | 影响分析游标与基线、筛选条件或快照不匹配。用目标参数重新开始报告。                       |
| `DOCS_NAVIGATION_INVALID`    | 导航视图定义、查询链接或分组无效。检查所报导航资源的结构与目标。                         |
| `DOCS_NAVIGATION_PLACEMENT`  | 请求的放置 ID 不属于该文档。使用当前发布物及视图中的有效放置。                           |
| `DOCS_NAVIGATION_TRANSFORM`  | 选定视图的导航转换失败。检查所报来源，确认它返回受支持的节点和路由。                     |
| `DOCS_QUERY_CYCLE`           | 文档查询经由一个或多个视图依赖自己的输出。缩小查询作用域，为视图建立明确的依赖顺序。     |
| `DOCS_DATA_INVALID`          | 变体数据文件格式错误或不符合 schema。修正诊断指向的文件，并使用生成器支持的字段。        |
| `DOCS_DATA_CONFLICT`         | 多个数据文件以相同的具体程度匹配当前维度。保留一份声明，或为组合维度添加明确的变体。     |
| `DOCS_QUERY_AMBIGUOUS`       | 查询匹配到同一文档或实体的多个版本。提供精确 Context，或处理冲突的候选版本。             |
| `DOCS_QUERY_RANGE`           | 集合分页的偏移量或上限无效。使用非负安全整数。                                           |
| `DOCS_QUERY_SOURCE`          | 当前查询找不到集合或视图。传入声明的 ID，并启用或发现所属来源。                          |
| `DOCS_RELATION_CONFLICT`     | 同一端点或排序对应的语义关系不兼容。检查提供该关系的生产方并解决冲突。                   |
| `DOCS_RELATION_CONTEXT`      | 关系变体不满足上下文约束。对齐关联实体的维度，或调整声明的关系策略。                     |
| `DOCS_RELATION_CURSOR`       | 关系游标过期或超出当前结果集。用选定的方向、类型和 Context 重新查询。                    |
| `DOCS_RELATION_UNKNOWN`      | 关系使用未登记类型，或目标无法解析。登记类型或修正关联的实体 ID。                        |
| `DOCS_SEMANTIC_MISSING`      | 当前发布物缺少语义索引或兼容的分片产物。使用语义目标重新构建，并部署完整修订版。         |
| `DOCS_SEMANTIC_REVISION`     | 语义索引修订版与预期不同。确认索引和 manifest 来自同一构建。                             |
| `DOCS_SHARD_INVALID`         | 固定的语义指针或分片包含无效数据、修订版或溯源。恢复完整匹配的产物，并验证其清单。       |
| `DOCS_TRACE_LIMIT`           | 证据遍历上限无效或无法继续追踪。为查询传入合适的正安全整数上限。                         |
| `DOCS_VIEW_INVALID`          | 原生视图或组合来源视图无效，或没有所属文档。检查匹配的手写页面、唯一来源关联和视图声明。 |

> `DOCS_ENTITY_CONFLICT` 如果同一个按钮的同一版属性定义来自多个提供方，请保留唯一的权威来源，或分别声明版本。

## 发布物、依赖与 Reader [#publication-reader]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/publication-reader/)。

| 诊断码                            | 原因与修复方式                                                                                     |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `DOCS_ARTIFACT_INTEGRITY`         | 清单条目缺失、格式错误，或与实际字节或构建版不符。恢复完整的对应版本，并用独立留存的摘要验证。     |
| `DOCS_ARTIFACT_INVENTORY_MISSING` | 输出缺少 artifacts.json。使用能够生成清单的版本重新构建，或恢复该版本实际附带的清单。              |
| `DOCS_BUILD_FAILED`               | Site 或 Next.js 开发构建因未分类错误中止。查看原始错误并修复失败的输入或宿主步骤后重建。           |
| `DOCS_BUILD_MISSING`              | 选中的发布目录或基线缺少 manifest。构建目标项目，或传入保留的发布物目录。                          |
| `DOCS_BUILD_REVISION`             | 实际构建与预期修订版不同。选择原版，或检查新版后更新预期。                                         |
| `DOCS_DEPLOYMENT_INVALID`         | 部署目标、输出布局或版本不符合适配器要求。重新构建并用该目标的文档选项暂存匹配的版本。             |
| `DOCS_DIFF_CURSOR`                | 差异游标与当前发布物组合或筛选条件不一致。重新开始比较。                                           |
| `DOCS_FEDERATION_INVALID`         | 联邦发布的映射无效或与本地路由冲突。检查挂载路径、来源清单和配置的修订版。                         |
| `DOCS_LINKER_MISSING`             | CLI 无法加载该请求需要的独立 Linker 包。在消费项目中安装兼容的 @docs-sdk-dev/linker。              |
| `DOCS_PACKAGE_INCLUDE`            | 包引用声明或所请求导出与已安装的文档包不符。核对声明的公开名称、授权和已安装修订版。               |
| `DOCS_PUBLICATION_INVALID`        | 构建、发布目标或交付适配器不一致。按修订版匹配服务端和公开文件，并核对声明的目标与输出路径。       |
| `DOCS_PUBLICATION_MISSING`        | 本地没有与所请求修订版匹配的发布记录。恢复该发布物，或构建并选用可用修订版。                       |
| `DOCS_PUBLIC_CONFLICT`            | 声明的产物与其他所有者或 Site 保留路径冲突。重命名输入或改变目标，确保每个发布路径只有一个所有者。 |
| `DOCS_READ_CURSOR`                | Markdown 或块读取游标无效，或绑定了其他修订版。先重新读取确切的当前资源，再开始分页。              |
| `DOCS_REFERENCE_CONFLICT`         | 多个发布物竞争同一个导入软件包。在此宿主中为每个包选择一个兼容的固定发布物。                       |
| `DOCS_REFERENCE_DENIED`           | 宿主没有为引用的外部项目授权固定发布物。提供明确授权的版本，或移除引用。                           |
| `DOCS_REFERENCE_INVALID`          | 文档身份、外部项目固定值或引用值格式错误。使用解析发布物支持的带类型身份及摘要。                   |
| `DOCS_REFERENCE_UNKNOWN`          | 无法解析被引用的文档、小节或实体。检查精确身份、维度及所属包的公开导出。                           |
| `DOCS_RELEASE_MISSING`            | 内容存储中没有请求的历史发布版。使用现有发布版 ID，或从保留的存储中恢复。                          |
| `DOCS_REMOTE_CHANGED`             | 远程发布物在读取过程中发生变化。固定一份已验证清单，从稳定的服务端修订版重试。                     |
| `DOCS_REMOTE_FETCH`               | 远程宿主返回错误或字节超出读取限制。检查 HTTP 响应、挂载路径和必需产物的服务器交付。               |
| `DOCS_REMOTE_PIN`                 | 远程固定值不是有效的 SHA-256 清单摘要。传入可信发布回执中的 64 位小写十六进制摘要。                |
| `DOCS_REMOTE_PIN_MISMATCH`        | 远程清单字节与独立提供的摘要不同。获取正确版本，只在确认来源后审查新固定值。                       |
| `DOCS_REMOTE_PUBLICATION_MISSING` | 远程 URL 没有提供产物清单。使用包含挂载路径的发布根地址，或恢复部署中的 artifacts.json。           |
| `DOCS_REMOTE_URL`                 | Site URL 不适合远程读取。使用不带内嵌凭据、查询参数和片段的 HTTP 或 HTTPS 根地址。                 |
| `DOCS_REVISION_CONFLICT`          | 条件写入前存储中的文档发生变化。重新读取当前修订版，审查差异后再提交。                             |
| `DOCS_SKILL_INVALID`              | Skill 或 `SKILL.md` 的指令、名称或文件有误。补齐必需字段，名称与目录一致，参考名唯一。             |
| `DOCS_SKILL_PACKAGE`              | Skill 发布物缺少所属包名或版本。在生产端的包清单中补齐二者。                                       |
| `DOCS_SKILL_REFERENCE`            | Skill 引用选择了不存在的文档版本或小节。使用完整的发布身份，并检查小节 ID。                        |
| `DOCS_STORE_INTEGRITY`            | 固定读取、批量读取或发布读取返回了错误的内容或文档修订版。对照持久状态核查标识与修订版后再开放。   |

> `DOCS_REFERENCE_UNKNOWN` 如果指南引用 `/guide/install/`，请在项目中运行 `docs explain /guide/install/`，核对目标路由和版本后再改链接。

## Web 宿主与渲染 [#rendering]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/rendering/)。

| 诊断码                     | 原因与修复方式                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DOCS_NATIVE_PAGE_CLIENT`  | 交互式原生页面导入了仅限 Node 的代码或客户端依赖图外的源文件。将导入移至服务端边界，或改为静态视图。 |
| `DOCS_NATIVE_PAGE_CONTENT` | 原生页面投影的内容不是语义块、块数组或内容组。让投影返回这三种形态之一。                             |
| `DOCS_NATIVE_PAGE_INVALID` | 原生页面缺少支持的项目相对 TypeScript 模块，或配置无效。检查声明的模块和所属渲染器。                 |
| `DOCS_NATIVE_VIEW_CONTENT` | 原生渲染器遗漏或重复发布的语义正文，或改变了标题顺序。只渲染一次正文，并保留可见锚点。               |
| `DOCS_NATIVE_VIEW_STALE`   | 渲染源与已经准备的 Web 发布物不同。使用当前原生源重新生成发布物后再渲染。                            |
| `DOCS_NEXT_ROUTE`          | 配置的原生 App Router 路由无法安全生成或映射。检查保留路由目录、路由参数和所属宿主模块。             |
| `DOCS_RENDERER_ANCHOR`     | 渲染器移除、重复或改写了规范锚点。原样渲染提供的锚点，或调用 renderDefault()。                       |
| `DOCS_RENDERER_ISLAND`     | 渲染器更改了已注册的 island 或其子激活插槽。通过 renderDefault() 保留其所有权边界。                  |
| `DOCS_WEB_ADAPTER_MISSING` | 生产端需要兼容的 Site 渲染器生成 Web 输出。安装合适的 Site 包，或改用可移植目标。                    |

> `DOCS_RENDERER_ANCHOR` 如果标题覆写移除了 `id="setup"`，请保留传入的 ID，重新构建后打开带有 `#setup` 锚点的页面。

## 元数据、站点审计与搜索 [#metadata-audit]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/metadata-audit/)。

| 诊断码                             | 原因与修复方式                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| `DOCS_EVAL_INVALID`                | 检索数据集或运行证据格式错误。按所报条目或断言补齐预期文本、引文或选择器。                         |
| `DOCS_EVAL_REVISION`               | 数据集或搜索索引与预期修订版不同。使用同一冻结数据集及发布物重新比较或运行。                       |
| `DOCS_LINK_BROKEN`                 | 链接指向当前发布物中缺失的路由、重定向、素材或标题。修正目标，或发布目标后重建。                   |
| `DOCS_METADATA_CANONICAL`          | 规范 URL 覆盖值缺少有效站点地址，或目标并非公开路由。设置 site.url，并选择公开的规范目标。         |
| `DOCS_METADATA_CONFLICT`           | 两个元数据输入提供了相同的约定资源或字段。保留一个所有者，或明确声明需要的覆盖。                   |
| `DOCS_METADATA_IMAGE`              | 社交分享图片缺失或超出公开资源边界。引用可用的公开图片，或捕获所需的本地素材。                     |
| `DOCS_METADATA_INVALID`            | 元数据格式有误或违反声明的 schema。核对所报字段，使用可序列化的自定义数据和互不重复的显示字段。    |
| `DOCS_METADATA_ROBOTS`             | robots 规则或站点路径无效。使用要求的站点相对路径格式，并检查部署后的 robots 输出。                |
| `DOCS_OG_ASSET_LIMIT`              | Open Graph 图像生成超出本地资源数量或字节上限。减少传给渲染器的字体和图形数量或大小。              |
| `DOCS_OG_ASSET_MISSING`            | 配置的字体或标志不在此发布物中。按声明所在路径解析，并将素材加入项目捕获范围。                     |
| `DOCS_OG_CACHE_READ`               | 图像构建无法读取缓存条目。检查路径和读权限，必要时用相同输入重新生成缓存。                         |
| `DOCS_OG_CACHE_WRITE`              | 图像构建无法保存缓存条目。确保缓存路径可写且可用，再重试。                                         |
| `DOCS_OG_DIMENSIONS`               | 图像的宽、高或像素面积超出支持范围。按诊断给出的范围调整尺寸。                                     |
| `DOCS_OG_ENGINE_MISSING`           | 默认图像渲染器无法加载可选引擎。在生产端安装兼容的渲染器依赖，或配置受支持的渲染器。               |
| `DOCS_OG_FONT_MISSING`             | 配置的图像渲染器没有适合目标语言或文本的字体。提供匹配的字体包或捕获本地字体。                     |
| `DOCS_OG_GENERATION`               | 选定的 Open Graph 生成器失败。检查底层异常、字体和模板设置，在使用图片前重新构建。                 |
| `DOCS_OG_INVALID_PNG`              | 渲染器返回的 PNG 无效、尺寸不符或体积过大。使结果符合声明的尺寸和字节上限。                        |
| `DOCS_OG_RENDERER`                 | 元数据指定了项目未登记的渲染器。登记该渲染器或选择已知渲染器。                                     |
| `DOCS_OG_TEMPLATE`                 | 元数据选择了未知的 Open Graph 模板。登记该模板，或改用可用模板。                                   |
| `DOCS_OG_UNKNOWN_GENERATOR`        | 无法选定配置的图像生成器。修正其标识符，并确认对应扩展贡献已启用。                                 |
| `DOCS_REDIRECT_INVALID`            | 重定向来源或目标无效、重复，或遮住现有页面。使用有效来源、唯一条目，以及构建中的目标或允许的 URL。 |
| `DOCS_SEARCH_CURSOR`               | 游标无效，或与查询和发布物不匹配。使用目标参数重新搜索。                                           |
| `DOCS_SEARCH_INVALID`              | 搜索适配器定义或返回分页有误。检查所报名适配器、查询契约和结果标识。                               |
| `DOCS_SEARCH_MISSING`              | 当前发布物没有搜索索引。使用搜索目标构建，并把索引与对应 manifest 一同部署。                       |
| `DOCS_SEARCH_UNAVAILABLE`          | 搜索后端无法响应。检查服务健康、端点访问和索引修订版，或使用允许的本地后备搜索。                   |
| `DOCS_SITE_ANCHOR`                 | 渲染 HTML 缺少公开的标题锚点。将准确的锚点恢复到可见的标题或语义目标上。                           |
| `DOCS_SITE_CANONICAL`              | 页面没有有效的规范 URL。设置 site.url，或提供正确的绝对规范地址。                                  |
| `DOCS_SITE_CANONICAL_DUPLICATE`    | 多个页面发布了相同的规范 URL。检查规范覆盖配置，为独立收录的页面使用各自的规范目标。               |
| `DOCS_SITE_DESCRIPTION`            | 渲染页面缺少有用的描述。在元数据中添加描述，以便搜索与预览说明页面内容。                           |
| `DOCS_SITE_FEED`                   | 发布的 RSS 缺少可读的频道或标题。修复 feed 生成器，并验证发布的 XML。                              |
| `DOCS_SITE_HEADING`                | 渲染页面没有合适的主标题。将发布文章标题渲染为主标题。                                             |
| `DOCS_SITE_HREFLANG`               | 语言版本缺少相互指向的替代链接。使用正确的语言标记，连接受影响且已发布的版本。                     |
| `DOCS_SITE_IMAGE_ALT`              | 渲染图片缺少替代文本。描述有用内容，或为装饰图片提供空的 alt。                                     |
| `DOCS_SITE_INDEXING`               | robots 指令、站点地图和规范策略对页面是否收录不一致。对齐输出，并从站点地图移除 noindex 页面。     |
| `DOCS_SITE_LINK`                   | 修复页面中失效的文件、路由或锚点链接。对宿主接管的路由使用 `rel="external"`。                      |
| `DOCS_SITE_METADATA_DUPLICATE`     | 渲染页面重复输出标题或链接预览等元数据。确保每项必需 head 值只由宿主布局中的一个来源输出。         |
| `DOCS_SITE_OG_URL`                 | Open Graph URL 与页面规范 URL 不一致。将二者设为相同发布地址。                                     |
| `DOCS_SITE_REDIRECT`               | 输出的重定向及其可读链接没有指向声明目标。重新构建重定向，并在暂存文件中检查二者。                 |
| `DOCS_SITE_ROBOTS`                 | robots.txt 的 Sitemap URL 或指令无效。使用部署后的绝对站点地图地址，并检查输出文件。               |
| `DOCS_SITE_SITEMAP`                | 部署缺少公开规范文档的可读站点地图。生成并上传与 manifest 匹配的站点地图。                         |
| `DOCS_SITE_SITEMAP_UNEXPECTED_URL` | 站点地图包含公开规范索引之外的 URL。移除不应列出的过期、非规范或受限地址。                         |
| `DOCS_SITE_SITEMAP_URL`            | 可被收录的规范页面未包含在站点地图中。检查收录策略，并重新生成包含该页面的站点地图。               |
| `DOCS_SITE_SOCIAL_ALT`             | Open Graph 图像没有替代文本。在元数据中为它添加描述。                                              |
| `DOCS_SITE_SOCIAL_FORMAT`          | 社交图像类型或尺寸与实际文件不匹配。改正元数据，或生成所声明的图像。                               |
| `DOCS_SITE_SOCIAL_IMAGE`           | 声明图片不在发布物中或没有公开 URL。将图片和当前版本一同发布，并检查绝对地址。                     |
| `DOCS_SITE_TITLE`                  | 渲染页面没有可读的文档标题。设置页面标题，或修复宿主 head 中的标题渲染。                           |
| `DOCS_SITE_VIEWPORT`               | 渲染的 HTML 缺少设备宽度的 viewport。通过宿主的文档 head 或元数据 API 设置 viewport。              |

> `DOCS_LINK_BROKEN` 对于 `/guide/install/#node`，请同时确认目标页面和 `node` 标题存在。修复后依次运行 `docs build` 和 `docs audit --site`。

## 操作、迁移与写入审查 [#operations]

[查看各错误码的修复方法和可分享链接](/zh-CN/reference/errors/operations/)。

| 诊断码                            | 原因与修复方式                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `DOCS_COMMAND_FAILED`             | 子进程或 CLI 命令失败。检查先前输出和退出状态，修复参数、输入或可执行文件后重试。                            |
| `DOCS_MIGRATION_CONFLICT`         | 多个来源页面或声明占用了同一目标。应用迁移前，在预览中解决冲突的输入。                                       |
| `DOCS_MIGRATION_CURSOR`           | 迁移文件游标无效或过期。从当前计划重新读取候选文件。                                                         |
| `DOCS_MIGRATION_FILE`             | 迁移候选中没有请求的文件。查看计划列出的路径，选择实际准备写入的文件。                                       |
| `DOCS_MIGRATION_SOURCE`           | 导入器无法读取或解释源配置或内容布局。在预览中核对来源根目录、目录清单和格式专属选项。                       |
| `DOCS_OPERATION_AUDIT_FAILED`     | 审计记录未写入，操作结果不变。检查返回结果和日志权限，不要为补日志而重试已成功的写入。                       |
| `DOCS_OPERATION_DENIED`           | 目标操作需要宿主未授权的影响范围。选择合适的只读操作，或用明确授权的配置运行。                               |
| `DOCS_OPERATION_FAILED`           | 处理程序失败而没有更具体的操作诊断。保留原始错误，检查输入和失败的宿主依赖后再试。                           |
| `DOCS_OPERATION_INPUT`            | 请求不符合操作的参数 schema 或前置条件。修正诊断中的路径，并使用带版本的操作描述符。                         |
| `DOCS_OPERATION_OUTPUT`           | 处理程序返回值不符合公开输出 schema。使用前对照声明的结果核对返回字段。                                      |
| `DOCS_OPERATION_UNKNOWN`          | 描述符或操作名不在当前注册表中。查询现有目录并使用该宿主上可用的版本。                                       |
| `DOCS_OPERATION_VERSION`          | 请求的操作版本与已安装描述符不同。查看宿主操作目录，使用支持的版本和 schema。                                |
| `DOCS_PLAN_CONTENT`               | 计划没有该文档及指定版本一侧的 Markdown 变更。选择计划列出的受影响文档及一侧。                               |
| `DOCS_PLAN_CURSOR`                | 保存的计划内容分页无效或过期。从当前修订版重新读取计划。                                                     |
| `DOCS_PLAN_INCOMPLETE`            | 计划缺少所需验证输入，或缺少保存的预览、修订版或产物差异。补齐锁文件等缺失输入，重新生成包含所需证据的计划。 |
| `DOCS_PLAN_STALE`                 | 来源输入或已审查的候选字节发生变化。重新生成并审查计划，再应用相应修订版。                                   |
| `DOCS_PLAN_UNKNOWN`               | 计划 ID 无效、缺失或已不再保留。在同一项目重新生成计划。                                                     |
| `DOCS_REFACTOR_ACCESS`            | 拟议修改会改变文档的访问规则或继承权限。先检查源和目标的访问策略，再单独审查授权变更。                       |
| `DOCS_REFACTOR_CONFLICT`          | 候选修改相互重叠或无法保留现有文档身份。拆分冲突修改，或解决目标冲突后重新规划。                             |
| `DOCS_REFACTOR_DYNAMIC`           | 展开属性、计算属性或其他动态声明需要人工检查。明确修改所属源文件后重新预览。                                 |
| `DOCS_REFACTOR_INPUT`             | 移动、改写或重构参数在捕获的项目中无效。修正诊断指向的来源和目标值。                                         |
| `DOCS_REFACTOR_LINK`              | 候选修改会留下无法解析或损坏的链接。修复所属源文件的链接或添加有效重定向，再重新预览。                       |
| `DOCS_REFACTOR_NAVIGATION_REVIEW` | 重构无法安全自动改写导航定义。应用前审查并修改所报放置的来源。                                               |
| `DOCS_REFACTOR_READ_ONLY`         | 引用字节来自生成内容或其他只读来源。修改所属输入，或通过已审查的重定向保留访问。                             |
| `DOCS_REFACTOR_RECOVERY`          | 外部修改阻止了自动回滚。检查重构日志，手工合并已审查的字节和当前文件。                                       |
| `DOCS_REFACTOR_TEMPLATE`          | 移动会改变继承的模板。检查目标文件夹的默认设置，并在应用前调整候选变更或目标位置。                           |
| `DOCS_REFACTOR_UNRESOLVED`        | 拟议重构引入了无法解析的引用。应用前修正目标或移除相关依赖。                                                 |
| `DOCS_WRITE_CONFLICT`             | 目标字节或文件系统状态与审查时不再一致。检查当前文件，重新生成候选后再应用。                                 |
| `DOCS_WRITE_FAILED`               | 宿主无法完成源文件写入。检查所报路径和底层文件系统错误，重试前确认写入结果。                                 |

> `DOCS_PLAN_STALE` 如果预览后有其他作者改动了页面，请去掉 `--apply` 重新运行原命令，比较改动后再使用新的审核哈希。

如果验证成功但部署失败，请对构建修订版运行 `docs verify`。确认实际上传的是当前发布物文件，且宿主使用了配置指定的 URL 前缀。若已安装依赖缺少文档，从实际使用该依赖的项目运行查询，对比确切的软件版本和文档版本。

## 为产品发布错误参考 [#publish-error-reference]

在 `content/catalog.md` 中用带显式 ID 的二级标题划分错误类别。在标题下创建两列表格，第一列用行内代码标记大写错误码，第二列填写原因和修复方法。在表格下方添加以同一错误码开头的引用块即可补充示例。

```md
## Export [#export]

| Code           | Cause and recovery                               |
| -------------- | ------------------------------------------------ |
| `EXPORT_EMPTY` | No rows match. Remove the date filter and retry. |

> `EXPORT_EMPTY` If the report ends before your first order, extend the date range.
```

将下列扩展保存为 `content/errors.extension.ts`。

```ts
import { errorReference } from "@docs-sdk-dev/core/authoring"

export default errorReference({
  scope: "errors",
  catalogs: [{ source: "content/catalog.md" }],
})
```

构建后打开 `/errors/export/#export-empty`，或通过 Reader 读取 `error:errors/export#EXPORT_EMPTY`。如需按语言或版本提供不同内容，请在每个来源条目上设置 `dimensions`。CLI 的 `docs error` 只查询 Docs SDK 自身的错误码。
