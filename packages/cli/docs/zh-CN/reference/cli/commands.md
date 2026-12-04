# 命令目录

| 命令 | 用途 |
| --- | --- |
| `docs start [--host <address>] [--port <port>]` | 运行由 `docs build --ssr` 构建的 Site，在每次请求时渲染页面。 |
| `docs preview [--port <port>]` | 提供已有发布物，无需执行项目代码或重新构建。 |
| `docs init [new-or-empty-directory] [--framework solid\|react\|next]` | 为所选宿主创建文档项目。 |
| `docs dev [--port <port>] [--workbench]` | 构建并提供站点，保存后重新构建，并原地更新已打开的页面；构建失败时在页面上显示错误。 |
| `docs op <id> [input-json\|-] [--extensions] [--allow read\|read,write] [--no-project-code]` | 按 ID 传入 JSON 并运行操作，输出结构化响应。用 `-` 从标准输入读取单个 JSON 输入。 |
| `docs operations [--extensions]` | 以 JSON 输出各操作的 ID、版本、效果及输入输出 schema。 |
| `docs guide [--advanced]` | 输出已安装版本的 Agent 指南。 |
| `docs verify-examples [--example <id>] --allow-execute` | 验证受信任文档示例声明的检查。 |
| `docs lsp` | 在 stdio 上提供 Markdown 和 MDX 语言服务器，支持实时诊断、路由与锚点补全、组件和属性补全、实体 ID 补全、悬停和转到定义。 |
| `docs mcp [--advanced [--extensions]] [--allow read\|read,write] [--no-project-code] \| --remote <site-url> [--pin <sha256>]` | 通过 stdio 将操作提供为 MCP 工具。默认只读，由 `--allow` 增加写权限。`--remote` 对照产物清单验证已部署的静态站点，并提供只读查询。 |
| `docs explain <target> [--expected-snapshot <sha256>]` | 说明公开内容的实际发现、组合和出处。 |
| `docs inspect <target>` | 说明公开内容的实际发现、组合和出处。 |
| `docs new <path> [--title <title>] [--kind markdown\|mdx\|json]` | 预览新文档的文件、标识和路由。 |
| `docs new <path> [--title <title>] [--kind markdown\|mdx\|json] --apply <review>` | 在捕获的源修订版上创建已复核的文档。 |
| `docs fix [file]` | 预览安全的链接修复，并报告尚未解决的诊断。 |
| `docs fix [file] --apply <review>` | 对一个手写文件应用已复核的确切链接修复。 |
| `docs skills [extension[#instance] [--read]]` | 列出已启用包中与版本匹配的 Skill，或将指定 Skill 作为参考资料读取。 |
| `docs typegen --project` | 根据捕获的项目生成 TypeScript 声明，无需发布物。 |
| `docs move <document> <destination> [--redirect]` | 预览语义重构的确切文件编辑、路由变化和未解析引用。 |
| `docs move <document> <destination> [--redirect] --apply <review>` | 将已复核的语义重构应用到同一个项目修订版。 |
| `docs rename undo <review>` | 恢复此前应用重构前的确切字节。 |
| `docs upgrade extension <name> --package <package> [--apply <review>]` | 安装前复核注册表条目。 |
| `docs rename document\|resource\|context\|dimension <from> <to> [--dimension <axis>] [--redirect]` | 预览语义重构的确切文件编辑、路由变化和未解析引用。 |
| `docs rename document\|resource\|context\|dimension <from> <to> [--dimension <axis>] [--redirect] --apply <review>` | 将已复核的语义重构应用到同一个项目修订版。 |
| `docs add [--package <name> \| --registry <file>]` | 列出已安装包或已检出注册表的模板、来源资源及扩展模块。 |
| `docs add <name> [--package <name> \| --registry <file>] [--mode copy\|package]` | 安装前复核注册表条目。 |
| `docs add <name> [--package <name> \| --registry <file>] [--mode copy\|package] --apply <review>` | 在项目锁保护下安装已复核的注册表条目。 |
| `docs audit [--site]` | 审计已捕获的文档，并可查看已验证 Site 发布物中渲染的 HTML。 |
| `docs resources plan <request-json>` | 根据捕获的资源声明说明派生路径，无需执行转换。 |
| `docs resources coverage <request-json>` | 对照声明及可选的固定语义索引，比较只指定部分键的请求上下文。 |
| `docs resources variants <request-json>` | 读取手写变体和显式请求的发布目标。 |
| `docs resources validate <request-json>` | 对照固定方案和目标契约核验暂存资源，无需重跑转换。 |
| `docs resources materialize <request-json>` | 用已捕获来源执行并验证一次资源转换，返回输出及出处。 |
| `docs context --validate <request-json>` | 根据项目声明的配置和兼容规则验证选择。 |
| `docs context --available-values <request-json>` | 列出某一维度的兼容值，保留其他选择。 |
| `docs scaffold preview <request-json>` | 编译并预览手写 Markdown 页、原生 JSON 文档或生成版本的固定覆盖层。 |
| `docs scaffold apply <request-json>` | 创建已复核的源文件，保留现有页面。 |
| `docs eject <resource> [--package <name> \| --registry <file>]` | 复核本地 Site 资源的来源、依赖及版本。 |
| `docs eject <resource> [--package <name> \| --registry <file>] --apply <review>` | 安装已复核的来源，保留本地改动。 |
| `docs doctor` | 报告项目配置、已安装 CLI 能力和发布物可用性，无需执行项目代码。 |
| `docs registry list (--package <name>\|--registry <file>)` | 列出已安装包或已检出注册表的模板、来源资源及扩展模块。 |
| `docs registry preview <name> (--package <name>\|--registry <file>) [--mode copy\|package]` | 安装前复核注册表条目。 |
| `docs registry apply <name> (--package <name>\|--registry <file>) [--mode copy\|package] --review <sha256>` | 在项目锁保护下安装已复核的注册表条目。 |
| `docs templates [package]` | 列出已安装 npm 包声明的数据模板。 |
| `docs add template <name\|package/name> [copy\|package]` | 预览已安装 npm 包中的模板，读取定义、版本和修订号。 |
| `docs add template <name\|package/name> [copy\|package] --apply <review>` | 以软件包或可编辑副本模式安装或升级已复核的模板。 |
| `docs sources inspect` | 查看捕获项目的适配器输入、来源修订版、发现探测及共享编排。 |
| `docs sources sync <name>` | 解析已注册的 Git 或 HTTP JSON 来源，并保存修订锁。 |
| `docs sources restore <name>` | 根据追踪的锁定记录恢复已注册来源的缓存。 |
| `docs module publish [--expected-snapshot <sha256>]` | 将声明的公开文档导出发布为 `dist/docs` 下按内容寻址的本地发布版本。 |
| `docs build [--ssr] [--profile] [--expected-snapshot <sha256>]` | 编译项目并原子发布 HTML、Markdown、清单及索引，可选用请求时 Site 渲染器。 |
| `docs deploy <static\|node\|vercel\|cloudflare> [--hybrid] [--revision <build-sha256>]` | Stage a verified local publication for a static host, Node, Vercel or Cloudflare. |
| `docs deploy verify <static\|node\|vercel\|cloudflare> [--hybrid] [--revision <build-sha256>]` | Verify a staged deployment and its pinned public publication without loading project code. |
| `docs build --isolated [--profile] [--expected-snapshot <sha256>]` | 在全新的私有运行目录构建独立固定的发布物和缓存，供验证使用。 |
| `docs prepare-web [--expected-snapshot <sha256>] [--private-output <path>]` | 编译公开 Web 发布物；使用 `privateOutput` 时另编译仅供请求授权的服务端发布物。 |
| `docs diff <baseline-dir> [--baseline-pin <sha256>] [--current-pin <sha256>]` | 比较两个已验证发布物的产物字节、路由、重定向、语义事实、证据及传递使用方。 |
| `docs diff-page <request-json>` | 读取一页发布变更。续读请求固定两个已验证的清单和所选部分。 |
| `docs history [<request-json>]` | 列出本地记录的静态发布物、当前修订版及锁所有者。可用 `limit` 限制一页，再用 `nextOffset` 和 `expectedHistoryRevision` 续读。 |
| `docs rollback <revision> <expected-current>` | 在当前修订与预期相符时，验证并激活已保存的静态发布物。 |
| `docs verify [--revision <sha256>] [--against <dist-dir>]` | 验证所有已发布产物的字节，也可固定清单摘要或比较已验证的构建目录。 |
| `docs diagnostics [--expected-snapshot <sha256>]` | 找出文档问题及其证据、豁免和可用的修复预览。 |
| `docs validate [--expected-snapshot <sha256>]` | 编译项目，不写入输出。 |
| `docs content-replace <request-json>` | 用复核过的 UTF-8 文本替换本地原生 JSON 文档。提供原始与候选字节的 SHA-256 摘要。 |
| `docs content-upgrade preview <request-json>` | 复核内置原生 JSON v2 升级及源和候选摘要。用 `includeCandidate: false` 省略完整候选文本。 |
| `docs content-upgrade apply <request-json>` | 在源锁保护下重新计算并应用复核过的原生 JSON v2 升级。 |
| `docs block inspect <request-json>` | 定位本地 Markdown 或原生 JSON 的手写块及嵌套路径，返回确切 UTF-16 源范围。后续分页固定到 `sourceRevision`。 |
| `docs block read <request-json>` | 编辑前读取确切的 Markdown 块或原生 JSON 值。带相同选择器和 `nextCursor` 重复请求，拼接分段的 UTF-8 文本。 |
| `docs block preview <request-json>` | 按固定修订版中的位置预览本地 Markdown 或原生 JSON 块的确切源字节。JSON 也接受块 ID。 |
| `docs block apply <request-json>` | 在项目源文件锁保护下应用已复核的 Markdown 或原生 JSON 块替换。 |
| `docs fragment preview <request-json>` | 预览单一来源的本地片段替换 Markdown，并比较编译后的项目页面。 |
| `docs fragment apply <request-json>` | 对照项目快照和候选摘要，写入已复核的共享 Markdown。 |
| `docs nav preview <request-json>` | 复核本地目录导航编辑的实际页面顺序。 |
| `docs nav apply <request-json>` | 核对项目修订版后，在源文件锁保护下写入已复核的导航字节。 |
| `docs mdx-apply <request-json>` | 在源文件锁保护下，应用已复核的本地 MDX 字面量属性改动。 |
| `docs mdx-inspect <request-json>` | 分页列出可编辑的 MDX 元素及源位置，无需渲染；用 `nextOffset` 和 `expectedRevision` 续读。 |
| `docs mdx <file> [<edit-json> <expected-revision>]` | 检查支持的 MDX 属性，或在 Markdown 和 HTML 中预览固定修订版的字面量改动。 |
| `docs inspect template <binding> [--expected-snapshot <sha256>]` | 说明模板绑定，包括章节、实际顺序、可编辑 schema 和使用方。 |
| `docs inspect-page <request-json>` | 分页读取模板绑定的使用方。续读时传入绑定、作为 `expectedSnapshot` 的返回快照和 `nextCursor`。 |
| `docs plan <request-json>` | 对照全部输出验证 `section.move` 并保存确切候选，需要提供检查时的快照。 |
| `docs plan-read <request-json>` | 读取保存的变更前后配置字节，或已变更文档的 Markdown。用相同选择器和 `nextCursor` 续读。 |
| `docs plan-artifacts <planId> [offset] [limit]` | 分页读取通过 `template.plan artifactDiff` 捕获的新增、修改和移除的交付产物。 |
| `docs plan-inputs <planId> [offset] [limit]` | 分页读取保存方案在应用时检查的捕获路径与修订版；若存在还包含声明环境的合并摘要。 |
| `docs template-preview <planId> [offset] [limit]` | 分页读取已复核方案保存的文档影响，包括共享绑定。 |
| `docs apply <planId>` | 输入保持不变时写入就绪方案中的候选字节，不触发构建。 |
| `docs read <identity-json> [section] [heading] [--context <json>]` | Read published Markdown by document, section or heading. Pass context to select a reading projection. Null when unavailable. |
| `docs projection-catalog <inventory-sha256>` | 读取固定发布物声明的交付契约。旧发布物返回 `null` 目录。 |
| `docs projections <request-json>` | 说明固定发布物中确切版本的 HTML 和 Markdown，包括记录的投影损失。 |
| `docs read-chunk <request-json>` | 按 UTF-8 分块读取确切文档版本或章节的 Markdown。保持顺序拼接，使用相同选择器和 `nextCursor` 直到没有下一页。 |
| `docs entities [options-json]` | 按主题前缀或类型发现已发布的实体 ID、类型及上下文，再用 `semantic.entity` 读取指定 ID。 |
| `docs entity <id> [context-json] [--no-relations]` | 解析给定上下文的实体变体，可选内联关联。 |
| `docs relations <id> [options-json]` | 分页读取语义索引中传入或传出的关系。同一个实体、方向、类型及上下文下复用 `nextCursor`。 |
| `docs trace <id> [context-json] [--max-steps <count>] [--include-editions]` | 沿 `derivedFrom` 和 `contains` 从实体追溯到底层事实。每一步都返回实体数据及源文件、修订号和行号。 |
| `docs context <query> [context-json \| --page <url>] \| --document <identity-json> [context-json] \| --batch <json> \| --package <name> --export <name> \| --intent <goal> --provider <name>... [--from <directory>] [--context <json>]` | 解析已发布项目或已安装包的公开文档导出。检查逻辑文档可了解其作用域维度、版本、出处和回退。 |
| `docs search <query> [context-json] [--limit <count>] [--cursor <cursor>]` | 在上下文允许的版本中用 BM25 排序，查找回答问题的章节。适合未知实体 ID 时使用。结果含供 `docs_read` 和 `semantic_trace` 使用的章节及文档 ID。 |
| `docs eval [dataset] [--run <isolated-run>] [--threshold <recall>] [--answers <file>] [--fix]` | 评估检索是否在请求版本中命中预期章节并引用预期来源。 |
| `docs impact-page <request-json>` | 读取一页影响报告中的指定部分。以相同选项、作为 `expectedSnapshot` 的当前快照和 `nextCursor` 续读。 |
| `docs review --against <dist-dir> --baseline-pin <sha256> [--expected-snapshot <sha256>] [--gate report\|errors\|strict] [--format markdown]` | 将固定发布物与当前来源对比，整理维护任务，并检查文档质量门禁。 |
| `docs impact [--files] [--against <dist-dir>] [--baseline-pin <sha256>] [--expected-snapshot <sha256>] [--format markdown]` | 说明文档、章节、实体及公开资源链接的变化。语义模式比较事实和章节内容，文件模式将变化归因到发布来源与资源链接。 |
| `docs context --changed [--base <git-ref>] [--against <dist-dir> --baseline-pin <sha256>]` | 检查文档契约，可限定为上次构建后变化的内容。 |
| `docs check [--changed] [--base <git-ref>] [--against <dist-dir> --baseline-pin <sha256>] [--expected-snapshot <sha256>]` | 检查文档契约，可限定为上次构建后变化的内容。 |
| `docs check-page <request-json>` | 分页读取契约发现项。使用相同请求、作为 `expectedSnapshot` 的 `snapshotRevision` 及 `nextCursor` 续读。 |
| `docs derivations [--document <id>...] [--scope <scope>] [--dimension <name>] [--context <json>] [--source <id>] [--status <state>] [--require-current] [--expected-snapshot <sha256>]` | 报告缺失、未追踪、过期及已同步的派生版本及其来源，可按目标上下文筛选，或查看某个来源影响的版本。 |
| `docs derivations-page <request-json>` | 分页读取派生记录。继续读取时沿用筛选条件和源快照，并传入 nextCursor。 |
| `docs derivations plan [--source-review <sourceReview>] [--document <id>...] [--scope <scope>] [--dimension <name>] [--context <json>] [--source <id>] [--expected-snapshot <sha256>]` | 核对要批量确认的来源和目标的具体修订。 |
| `docs derivations confirm <review>` | 重新验证来源、目标和确认文件后，写入一批已经复核的确认记录。 |
| `docs derivations migrate <legacy-publication>` | 导出派生确认文件，保留旧发布物中记录的来源修订。 |
| `docs migrate <fumadocs\|mintlify\|docusaurus\|starlight\|vitepress\|nextra\|gitbook\|lenso> [source] [--scope <scope>] [--source-base <path>] [--locales <en,fr> [--default-locale <en>] [--i18n-parser dot\|dir] [--hide-locale never\|default-locale\|always]] [--preview]` | 将其他文档系统的内容编译为 Docs SDK 迁移计划。列出页面 ID、路由、顺序、变更 URL 的重定向，以及无法迁移部分的带位置诊断。只读。 |
| `docs migrate-page <request-json>` | 分页复核 Fumadocs 迁移的一个部分。续读或切换部分时，将返回的 `planRevision` 传作 `expectedPlan`。 |
| `docs migrate-file <request-json>` | 将固定迁移计划中的一个候选文件按 UTF-8 分块读取。带 `nextCursor` 重复同一请求并拼接文本。 |
| `docs migrate <fumadocs\|mintlify\|docusaurus\|starlight\|vitepress\|nextra\|gitbook\|lenso> [source] [--scope <scope>] [--source-base <path>] [--locales <en,fr> ...] --write [--expected-plan <sha256>] \| --undo --expected-plan <sha256>` | 原子地将已复核的页面、元数据和重定向写到新目录。`expectedPlan` 强制使用已复核的字节，并识别幂等重试。 |
