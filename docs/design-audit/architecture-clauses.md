# Original architecture clauses and implementation evidence

The original Space export is numbered from zero. Within each document, line numbers are one-based and include blank lines. The SHA-256 values identify the exact UTF-8 export. Short source excerpts disambiguate repeated topics. Each row links to the specific evidence or limitation below. A single source line can contain several requirements. Historical progress entries and example code are distinguished from active requirements. Consult [the run record](architecture.md) for the exact tests executed this round.

## 13. Next-generation Architecture, Documentation Dependencies & Competitive DX RFC

[Source](https://chatgpt.com/space/page_6b0eacf7ad6881918c0f4c6be9e8df9f) · SHA-256 `76a5b05cc224b99fa15c58ffaaeef293acdc7369674099f1aaf938cacaeea3a4`

| Source line | Clause or identifying text | Evidence |
| ---: | --- | --- |
| 4 | The Space's product vision, SDK/Site/Framework layering, Runtime v0.2, Template … | [Design scope](#design-scope) |
| 8 | core/model, semantic, edition-model  ·  Keep identity independent of path and pl… | [Semantic identity and relations](#semantic-identity-and-relations), [Edition resolution](#edition-resolution) |
| 9 | core/content, template, collection-view  ·  A Module publishes reusable content,… | [Shared document placements](#shared-document-placements), [Fragment authority](#fragment-authority) |
| 10 | core/document-reader  ·  Its subpath currently installs twelve parser/serializat… | [Heading reads](#heading-reads), [Reader dependency budget](#reader-dependency-budget) |
| 11 | reader, artifacts, cli/publications  ·  Reuse inventory digests, pinned hosts, h… | [Dependency resolution](#dependency-resolution), [Pinned shards](#pinned-shards) |
| 12 | core/providers, TypeScript, OpenAPI, cli/example-runtime  ·  Keep compiler and e… | [Provider inputs and outputs](#provider-inputs-and-outputs), [Fact-level evidence](#fact-level-evidence) |
| 13 | impact, dependency-impact, projection-cache  ·  Use existing semantic edges and … | [Incremental parity](#incremental-parity), [Change attribution](#change-attribution) |
| 14 | CLI operations, MCP, bundled skill  ·  Lead with Context and Check. Use native f… | [Default MCP tools](#default-mcp-tools), [Agent permissions](#agent-permissions) |
| 15 | Site and Framework  ·  Share runtime, editions, origins and snapshot across navi… | [Development inspector](#development-inspector), [Host-owned layout](#host-owned-layout) |
| 17 | Markdown alone remains a valid input. Public exports can grow independently of f… | [Plain Markdown](#plain-markdown), [Dependency resolution](#dependency-resolution) |
| 18 | Start resolution at the actual importing location; record the installed software… | [Dependency resolution](#dependency-resolution), [Integration recipes](#integration-recipes) |
| 20 | - Upgrade. Compare two explicit dependency snapshots, trace public references an… | [Software upgrade impact](#software-upgrade-impact) |
| 21 | - Overlay. Compose existing slots and overrides with owner, upstream pin, constr… | [Overlay precedence](#overlay-precedence) |
| 22 | - Lock. Capture resolved software and publication revisions, integrations and ov… | [Integration recipes](#integration-recipes), [Overlay precedence](#overlay-precedence) |
| 23 | - Point-of-need. Address documentation by CLI command, error, feature, context o… | [Editor protocol](#editor-protocol), [Command entry points](#command-entry-points) |
| 24 | - Integration. Third parties can ship Guide/Recipe exports with an intent, softw… | [Integration recipes](#integration-recipes) |
| 25 | - Evidence. Keep extracted facts, human assertions, unverified content and check… | [Fact-level evidence](#fact-level-evidence) |
| 26 | - Feedback. Structured local documentation gaps record failed references, unavai… | [Local feedback](#local-feedback) |
| 28 | 0. Audit current main and existing design, measure costs, reduce default Agent s… | [Default MCP tools](#default-mcp-tools), [Reader dependency budget](#reader-dependency-budget) |
| 29 | 1. Package a standalone runtime; publish, discover and consume portable public e… | [Dependency resolution](#dependency-resolution), [Pinned shards](#pinned-shards) |
| 30 | 2. Link by install location; demonstrate two software versions and a third-party… | [Integration recipes](#integration-recipes), [Software upgrade impact](#software-upgrade-impact), [Overlay precedence](#overlay-precedence) |
| 31 | 3. Verify scoped evidence, replay a docs lock, expose local gaps, validate clean… | [Fact-level evidence](#fact-level-evidence), [Local feedback](#local-feedback), [Incremental parity](#incremental-parity) |
| 32 | 4. Exercise context across the Site and Inspector, navigation, search, mobile, a… | [Development inspector](#development-inspector), [No-config Markdown](#no-config-markdown), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 33 | 5. Run Fumadocs native, Fumadocs + SDK, Site + file tools, Site + Context/Check,… | [Historical comparisons](#historical-comparisons), [Excluded scenario](#excluded-scenario) |
| 34 | Acceptance also requires changing a real software API, checking affected documen… | [Software upgrade impact](#software-upgrade-impact), [Isolated package installs](#isolated-package-installs), [No-config Markdown](#no-config-markdown) |
| 36 | Budget zero compiler/parser, UI, CLI and MCP runtime dependencies in the standal… | [Reader dependency budget](#reader-dependency-budget), [Pinned shards](#pinned-shards) |
| 37 | Baseline on main, single local runs with Bun's frozen lock: bun run bench 1000 r… | [Historical record](#historical-record) |
| 39 | On feat/documentation-dependencies, 9e1c7d4 extracts the standalone Reader and p… | [Historical record](#historical-record) |
| 41 | 私有 PR #494 已包含消费位置解析、公共导出、三种分发方式、独立 Reader、Integration Modules、升级影响、Overlay 与锁、事… | [Historical record](#historical-record) |
| 42 | 独立安装抽样：同一 openPinnedReader 浏览器入口 gzip 从 47,498 B 到 2,070 B，传递安装从 115 到 0；Node 新进… | [Historical record](#historical-record) |
| 43 | 9 个真实模型会话均完成两个版本的精确修改且通过产物检查。两发布版任务中，Docs Site + Context 相比文件工具输入 token 降 57%，用时… | [Historical record](#historical-record) |
| 44 | 阅读对照已在真实 Fumadocs UI 和 Docs Site 开展。390px 视口发现标题永久链接及快速输入搜索的可用性问题，正在修复并复测。 | [Historical record](#historical-record) |
| 46 | Implementation and acceptance matrix, head a85b1c8, ready for review. Public exp… | [Historical record](#historical-record) |
| 47 | A clean detached checkout passed 457 Node tests, 71 Chromium tests, type checkin… | [Historical record](#historical-record) |
| 48 | Compared with the main Core reader, transitive packages fell from 115 to zero, i… | [Historical record](#historical-record) |
| 49 | Reading benchmark: 24/24 for the official Fumadocs starter and 24/24 for Docs Si… | [Historical record](#historical-record) |
| 50 | Agent benchmark: nine real sessions passed across two corpora. Compared with nat… | [Historical record](#historical-record) |
| 51 | Both GitHub Verify runs passed on a85b1c8: push and pull request, attempt 2. The… | [Historical record](#historical-record) |
| 53 | Recipes can now name example exports, including full source and the per-check ev… | [Integration recipes](#integration-recipes), [Fact-level evidence](#fact-level-evidence) |
| 54 | Fumadocs migration now uses the same YAML parser as the page compiler, keeps str… | [Excluded scenario](#excluded-scenario) |
| 55 | Site reading verification passed 114 browser checks across Chromium, Firefox and… | [Historical record](#historical-record) |
| 57 | PR #494, combined engineering commit 9033de5. Installed Reader still has zero tr… | [Historical record](#historical-record) |
| 58 | Overlay composition now accepts public exports from independently installed soft… | [Overlay precedence](#overlay-precedence), [Integration recipes](#integration-recipes) |
| 59 | Thousand-page build experiment. Interleaving the same real operations on main an… | [Build cost and RSS](#build-cost-and-rss) |
| 60 | Five-arm maintenance experiment. Twenty fresh model sessions covered a seven-fil… | [Historical comparisons](#historical-comparisons) |
| 62 | Private PR #494 merged to main at 0de5f60. Its tree matched the verified branch … | [Historical record](#historical-record) |
| 63 | Independent local acceptance on the final tree passed frozen installation, type … | [Historical record](#historical-record) |
| 65 | A theme can supply a complete Solid layout. Docs Site supplies the document, nav… | [Theme inheritance](#theme-inheritance), [Host-owned layout](#host-owned-layout) |
| 66 | Sites can choose an installed package export and optionally load its client enha… | [Theme inheritance](#theme-inheritance), [Host-owned layout](#host-owned-layout) |
| 68 | The official default Site shell is now exported as uiSdkTheme from @docs-sdk-dev… | [Theme inheritance](#theme-inheritance), [Host-owned layout](#host-owned-layout) |

## 14. Docs SDK — Content Foundation & Composable Capabilities v0.3

[Source](https://chatgpt.com/space/page_610949600ab4819180bc41a38943ff2b) · SHA-256 `296b6b9a2a2ad70ecd2e602b92bdae6e09855f227753c6f406f8abbf306e4f64`

| Source line | Clause or identifying text | Evidence |
| ---: | --- | --- |
| 2 | 2026-11-27 第三轮产品架构深化。用户明确要求保留前两轮讨论与新增 Semantic Composition、Document View，并要求 Doc… | [Design scope](#design-scope) |
| 4 | UI SDK's value is a reusable solution to difficult recurring problems (focus, se… | [Isolated package installs](#isolated-package-installs), [Content product proof](#content-product-proof) |
| 6 | Foundation (Docs SDK): portable model, schema/codecs, content capabilities and t… | [Isolated package installs](#isolated-package-installs), [Installed Site starter](#installed-site-starter), [Embedded Solid application](#embedded-solid-application) |
| 10 | Block / inline node  ·  Typed content tree (paragraph, marks, nested list/table,… | [Content and inline schema](#content-and-inline-schema) |
| 11 | Fragment  ·  Reusable independently addressable content (can be a tree or select… | [Fragment authority](#fragment-authority) |
| 12 | Document  ·  Stable identity, typed metadata, content tree or references, locale… | [Semantic identity and relations](#semantic-identity-and-relations) |
| 13 | Entity  ·  Independent domain facts (API/prop/component/author/tag/product); may… | [Provider inputs and outputs](#provider-inputs-and-outputs) |
| 14 | Relation  ·  Typed semantic and dependency edges with evidence/context/revision | [Semantic identity and relations](#semantic-identity-and-relations), [Change attribution](#change-attribution) |
| 15 | View / Placement  ·  Select, compose, organize content for a consumer; independe… | [Shared document placements](#shared-document-placements) |
| 16 | Keep Authoring source/CST/AST (exact original bytes, syntax/source spans), norma… | [Content and inline schema](#content-and-inline-schema), [Projection fidelity](#projection-fidelity) |
| 17 | Schema supports typed extensible block/mark types, attribute constraints, child/… | [Native file versioning](#native-file-versioning) |
| 19 | Conceptual capability groups, NOT mandatory packages or dozens of wrapper factor… | [Design scope](#design-scope) |
| 22 | Model & codecs  ·  parseDocument, defineBlock, validateContent, convert/serializ… | [Native file versioning](#native-file-versioning), [Content and inline schema](#content-and-inline-schema) |
| 23 | Identity & references  ·  resolveReference, backlinks, transclusion, pinned revi… | [Reference resolution](#reference-resolution) |
| 24 | Context & composition  ·  resolveContext, composeContent, include, selectVariant… | [Edition resolution](#edition-resolution), [Fragment authority](#fragment-authority), [Overlay precedence](#overlay-precedence) |
| 25 | Collection & query  ·  typed records/metadata schemas, filter/sort/project/pagin… | [Collection queries](#collection-queries) |
| 26 | Views & navigation  ·  createView, createDocumentTree, breadcrumbs, editions, li… | [Navigation and outline](#navigation-and-outline), [Mounted routes and SEO](#mounted-routes-and-seo) |
| 27 | Retrieval & evidence  ·  search, query, trace, source mapping, scoped retrieval,… | [Search interaction](#search-interaction), [Located facts](#located-facts) |
| 28 | Change & edit  ·  diffContent, applyPatch, createEditSession, map positions, pro… | [Editor transactions](#editor-transactions), [Guarded template editing](#guarded-template-editing) |
| 29 | Verification  ·  diagnostics, schema/content contracts, stale references, covera… | [Documentation contracts](#documentation-contracts), [Fact-level evidence](#fact-level-evidence) |
| 30 | Projection  ·  render/transform content to HTML/Markdown/JSON/plain text/Agent/h… | [Projection fidelity](#projection-fidelity) |
| 31 | Revision & publication  ·  immutable revisions/snapshots, candidate preview, pub… | [Revisioned stores](#revisioned-stores), [Pinned shards](#pinned-shards) |
| 32 | High-level recipes combine primitives: Reusable Content, Multi-edition Guide, Co… | [Integration recipes](#integration-recipes), [Content product proof](#content-product-proof) |
| 33 | Candidate API (not shipped or frozen): | [Design scope](#design-scope) |
| 50 | Result contains content + dependency/evidence + diagnostics; no implicit remote … | [Reference resolution](#reference-resolution), [Fragment authority](#fragment-authority), [Change attribution](#change-attribution) |
| 52 | View selects documents/fragments/queries, applies Context, resolves composition,… | [Shared document placements](#shared-document-placements), [Collection queries](#collection-queries) |
| 54 | Support pure Content Model/Schema/Mutation semantics in memory/browser without C… | [Editor transactions](#editor-transactions) |
| 56 | Separate Provider (read/extract from external authoritative source) from Store (… | [Revisioned stores](#revisioned-stores), [Provider inputs and outputs](#provider-inputs-and-outputs) |
| 57 | Multi-tenant/personalized products: tenant/store scoped access, authorization at… | [Authorized reading](#authorized-reading) |
| 59 | A. Mintlify-like docs product: Git/CMS sources, docs+API provider, shared snippe… | [CMS source and delivery](#cms-source-and-delivery), [API references](#api-references), [Git pins and host permissions](#git-pins-and-host-permissions) |
| 60 | B. Content editor: existing text editor adapter + block schema + content edit se… | [Editor transactions](#editor-transactions), [Revisioned stores](#revisioned-stores) |
| 61 | C. Blog/CMS-like site: simple Markdown posts plus JSON content, collections/quer… | [Blog archive and feed](#blog-archive-and-feed) |
| 62 | D. Fumadocs or other existing site: source inventory + missing/stale docs covera… | [Excluded scenario](#excluded-scenario) |
| 63 | One illustrative showcase: an authentication Fragment referenced in quickstart, … | [Shared document placements](#shared-document-placements), [Change attribution](#change-attribution) |
| 65 | 0. Preserve all audit issues, fix correctness (fact/provenance/relations/revisio… | [Semantic identity and relations](#semantic-identity-and-relations), [Snapshot inputs](#snapshot-inputs), [Guarded template editing](#guarded-template-editing), [Provider inputs and outputs](#provider-inputs-and-outputs), [TypeScript declarations](#typescript-declarations) |
| 66 | 1. Thin Content Foundation slice: framework-neutral normalized tree + source map… | [Content and inline schema](#content-and-inline-schema), [Fragment authority](#fragment-authority), [Projection fidelity](#projection-fidelity) |
| 67 | 2. Document View + typed collections/query, independent provider + reader/query;… | [Shared document placements](#shared-document-placements), [Collection queries](#collection-queries), [Embedded Solid application](#embedded-solid-application), [Search interaction](#search-interaction) |
| 68 | 3. Editing/publication slice: native JSON and source-preserving Markdown edit wi… | [Editor transactions](#editor-transactions), [Revisioned stores](#revisioned-stores), [Pinned shards](#pinned-shards) |
| 69 | 4. Improve SDK distribution and adoption: small stable API, optional package bou… | [Installed guidance](#installed-guidance), [Owned source copies](#owned-source-copies), [Agent maintenance tasks](#agent-maintenance-tasks), [Git pins and host permissions](#git-pins-and-host-permissions) |
| 71 | UI SDK Core and Compose Behaviors: real reusable behaviors, custom primitives, t… | [Design scope](#design-scope) |
| 73 | Do not build a universal DB/query language, graph DB/vector DB requirement, CMS … | [Future design decision](#future-design-decision) |
| 136 | - #205 在静态站点发布指针切换前终止真实子进程，验证旧版本仍可读取。另一个本地工作目录用相同依赖和源码重建，产物清单修订一致。这项验证覆盖进程中断，断电和… | [Durability boundaries](#durability-boundaries) |
| 154 | - #220 使用 Chromium 的输入法协议在 ProseMirror 中切换中文候选、提交和取消，并核对预览和发布后的内容。这项测试覆盖浏览器组合输入流… | [Device scope](#device-scope) |
| 195 | - #253 两个独立 CLI 进程证明，受信任的项目代码读取不同环境变量时，源码快照可以相同，而 HTML、构建修订和发布清单指纹不同。恢复环境变量原值可重现… | [Replay policy](#replay-policy) |
| 201 | 三条 PR 均已合并。主分支代码与组合测试版本一致。288 个单元测试、37 个浏览器测试及六个安装包的消费者检查通过。检索 Recall@3 100%，MRR… | [Replay policy](#replay-policy) |
| 240 | SQLite 适配器在 DELETE 和 WAL 两种日志模式下都通过了进程中断测试。测试在批量草稿写入、发布和回滚提交前终止写入进程，重新打开数据库后核对上次… | [Durability boundaries](#durability-boundaries) |
| 245 | 两个独立浏览器可以通过 HTTP 同步同一份 ProseMirror 草稿。私有宿主示例可用 SQLite 保存已确认的编辑步骤。集成测试终止服务进程后重发同一… | [Device scope](#device-scope) |
| 248 | 主题和浏览器示例从项目快照读取本地 JavaScript、TypeScript、JSON、原始文本与 Vite 识别的直接导入资源。真实构建检查了旧快照和新发布… | [Moved source replay](#moved-source-replay) |
| 283 | Fumadocs 接入与迁移验收（#359–#361）。UI SDK 真实目录的 4 个嵌套导航项现在按源路径和顺序识别。迁移预览在传播依赖错误后统计可写页面：… | [Excluded scenario](#excluded-scenario) |
| 289 | 源文件写入重试验收（#377–#379）。共享 Markdown 片段的预览和应用都会校验原始文本及候选文本能否按 UTF‑8 精确往返。共享片段和导航元数据写… | [Device scope](#device-scope) |
| 448 | #491 为 Template 加入可选合同。模板可指定条目应提供的语义实体类型，以及必须保留章节内容的投影目标。CLI 和 MCP 的模板检查会返回声明。必需… | [Template contracts](#template-contracts) |
| 449 | 完整本地验证通过并合入 main。435 个单元测试和 68 个 Chromium 测试通过。检索 recall@3 为 1.0，25 项引用全部正确。本次核对… | [Durability boundaries](#durability-boundaries), [Device scope](#device-scope), [Visual review](#visual-review) |

Lines 33–49 are illustrative APIs. Lines 74–449 form the implementation history, indexed by PR in the original. Above, the history entries that explicitly call out pending validation or a closing decision have their own rows. The intervening status and PR paragraphs remain attributed to the historical revisions.

## 15. Product Architecture — SDK, Site & Framework

[Source](https://chatgpt.com/space/page_f178275c6ecc8191acc8f7983f567d74) · SHA-256 `a41ad99ad821995ed00a78b85c7198d92f3e776491303799098455fbd5590fff`

| Source line | Clause or identifying text | Evidence |
| ---: | --- | --- |
| 1 | 核心决定：Docs SDK 本身只是一套 SDK / Foundation，不再同时承担完整文档网站框架与静态站点生成器的产品身份。 在其上建立独立产品：Doc… | [Isolated package installs](#isolated-package-installs) |
| 4 | 因此采用 SDK Foundation + Products。底层共享 Core、Compiler、Template、Source、Agent 和 Diagno… | [Isolated package installs](#isolated-package-installs) |
| 7 | Docs SDK 是通用文档基础设施，不提供唯一的完整网站体验，也不假设文档最终一定渲染成 Web 页面。 | [Isolated package installs](#isolated-package-installs) |
| 9 | - Document Model / IR | [Content and inline schema](#content-and-inline-schema) |
| 10 | - Behaviors / Primitives | [Navigation and outline](#navigation-and-outline) |
| 11 | - Template Engine | [Guarded template editing](#guarded-template-editing) |
| 12 | - Collections / Dimensions / Scope | [Edition resolution](#edition-resolution), [Collection queries](#collection-queries) |
| 13 | - Sources / Resolver / Graph | [Provider inputs and outputs](#provider-inputs-and-outputs), [Semantic identity and relations](#semantic-identity-and-relations) |
| 14 | - Diagnostics / Provenance | [Located facts](#located-facts) |
| 15 | - Agent Interface / structured operations | [Agent permissions](#agent-permissions) |
| 16 | - Compiler 与多目标内容投影 | [Projection fidelity](#projection-fidelity) |
| 17 | - Plugin Contracts | [Extension ordering](#extension-ordering) |
| 18 | 核心要求：框架与宿主无关；不依赖 Solid、React、DOM、CSS 或 Web Router；可在 Node、Bun、Workers 等适合的环境使用；支… | [Isolated package installs](#isolated-package-installs), [Deployment adapters](#deployment-adapters) |
| 20 | Docs Site 是面向大多数开发者的开箱即用文档网站产品，定位接近 Fumadocs、Starlight 这类完整产品，但由 Docs SDK 驱动。 | [Installed Site starter](#installed-site-starter) |
| 22 | - 创建项目后即可得到完整、精致、响应迅速的文档网站。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 23 | - 默认提供导航、Sidebar、TOC、Search、MDX、代码展示、Playground、版本与语言切换。 | [Navigation and outline](#navigation-and-outline), [Search interaction](#search-interaction), [Semantic MDX](#semantic-mdx), [Documentation examples](#documentation-examples) |
| 24 | - 提供 Templates、Collections 和官方内容模板。 | [Root project configuration](#root-project-configuration), [Content product proof](#content-product-proof) |
| 25 | - 提供 SEO、Sitemap、部署配置及静态输出能力。 | [Mounted routes and SEO](#mounted-routes-and-seo), [Static and server delivery](#static-and-server-delivery) |
| 26 | - 内置 Agent Skills、项目说明、文档查询与诊断入口。 | [Installed guidance](#installed-guidance), [Agent permissions](#agent-permissions) |
| 27 | - 默认 Web UI 以 SolidJS 2 为首发实现，并尽可能使用 UI SDK 构建交互组件。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 28 | 产品原则：普通用户无需理解 SDK 内部架构；简单 Markdown 页面保持简单；默认 Preset 直接可用；SSG 是重要构建模式，但不等于产品全部定义；… | [Plain Markdown](#plain-markdown), [No-config Markdown](#no-config-markdown) |
| 29 | 候选入口：create-docs-site、docs dev、docs build、docs validate。命令和包名仍需核验。 | [Scaffold and edit](#scaffold-and-edit) |
| 31 | Docs Framework 面向已经拥有应用、希望把文档能力嵌入其中的高级开发者。 | [Embedded Solid application](#embedded-solid-application) |
| 32 | 典型场景：在开发者 Dashboard 中嵌入 API Reference；为组件库官网构建完全自定义的文档体验；在产品应用内提供 contextual hel… | [Embedded Solid application](#embedded-solid-application) |
| 33 | 提供：Framework Adapters（Solid、React 等，按阶段交付）、Routing Integration、Headless Document… | [Embedded Solid application](#embedded-solid-application) |
| 34 | Docs Framework 不应成为另一套独立内容引擎。它是 SDK 的框架集成层与开发者产品入口。它可以提供 UI 集成便利，但不强制使用 Docs Sit… | [Embedded Solid application](#embedded-solid-application) |
| 35 | 首发顺序：Solid-first；React/Next.js 尽早完成最小真实接入验证；Vue、Svelte 等按真实采用需求扩展。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope), [Future design decision](#future-design-decision) |
| 37 | Docs Studio 暂时只作为未来方向，不进入首批实现。可能提供可视化导航管理、Template 编辑、版本/框架预览、诊断浏览、协作编辑和 Agent 辅… | [Future design decision](#future-design-decision) |
| 39 | 逻辑关系：Docs SDK → Docs Framework → Docs Site。更准确地说，Docs Site 可以组合 Docs SDK 与 Docs … | [Isolated package installs](#isolated-package-installs) |
| 41 | - Docs SDK 不依赖 Docs Framework 或 Docs Site。 | [Isolated package installs](#isolated-package-installs) |
| 42 | - Docs Framework 依赖 SDK 的公开契约，不依赖 Site 的实现。 | [Isolated package installs](#isolated-package-installs) |
| 43 | - Docs Site 是产品组合层，可以依赖 SDK 与所需 Framework Adapter。 | [Installed Site starter](#installed-site-starter), [Isolated package installs](#isolated-package-installs) |
| 44 | - Site 的默认布局、主题、导航外观不能泄漏进 Core。 | [Isolated package installs](#isolated-package-installs), [Theme inheritance](#theme-inheritance) |
| 45 | - Framework 不要求使用 Site 的默认 UI。 | [Embedded Solid application](#embedded-solid-application) |
| 46 | - CLI 是独立工具层，可以分别提供 Site 与 Framework 命令；网站运行时不依赖 CLI。 | [Command entry points](#command-entry-points), [Isolated package installs](#isolated-package-installs) |
| 47 | - Lenso CLI 是可选命令宿主入口，不是 Docs SDK 的内部依赖。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 49 | 不要把 SSG 当成与 Framework 平行的产品。SSG、SSR、动态渲染是构建/交付模式；Solid、React、Vue、Svelte 是框架适配目标；… | [Static and server delivery](#static-and-server-delivery), [Embedded Solid application](#embedded-solid-application) |
| 52 | Foundation  ·  文档模型与能力  ·  Docs SDK | [Isolated package installs](#isolated-package-installs) |
| 53 | Framework Integration  ·  接入应用与框架  ·  Solid / React Adapter | [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 54 | Product  ·  完整用户体验  ·  Docs Site | [Installed Site starter](#installed-site-starter) |
| 55 | Rendering / Delivery Mode  ·  如何生成和交付  ·  SSG / SSR / dynamic | [Static and server delivery](#static-and-server-delivery) |
| 56 | Consumer  ·  谁使用结果  ·  Website / App / CLI / Agent | [Command entry points](#command-entry-points), [Embedded Solid application](#embedded-solid-application) |
| 57 | Docs Site 首先提供优秀的静态生成体验，但不应在架构上排斥 SSR。Docs Framework 允许应用根据宿主选择 SSG、SSR 或动态数据加载。 | [Static and server delivery](#static-and-server-delivery) |
| 59 | 静态生成和框架运行并不互斥。相同文档系统可以预渲染为 HTML，也可以在服务器上动态渲染；它们共享内容解析、Template、路由解析、元数据和输出契约。 | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 60 | 若拆成两个独立引擎，会重复维护 MDX/Markdown 编译、Document IR、Graph、Template/Collection、Search Ind… | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 61 | 因此：Docs Site 是产品，不是第二套 Core；SSG 是 Docs Site 的重要输出模式；Docs Framework 是 SDK 的框架集成方式… | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 63 | Docs SDK、UI SDK、Design SDK 是互补但独立的基础设施： | [Design scope](#design-scope) |
| 64 | - Docs SDK：文档内容、语义、结构、查询和维护。 | [Semantic identity and relations](#semantic-identity-and-relations) |
| 65 | - UI SDK：交互行为、状态和可组合 UI Primitives。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 66 | - Design SDK：设计 Token、Design Contract、Recipe、映射、样式生成和验证。 | [Future design decision](#future-design-decision) |
| 67 | Docs Framework 与 Docs Site 的默认 Web 交互优先使用 UI SDK；视觉主题未来可以使用 Design SDK，但 Docs Co… | [Theme inheritance](#theme-inheritance), [Isolated package installs](#isolated-package-installs) |
| 69 | 建议初期在一个 Docs SDK Monorepo 中开发，以减少跨层契约迭代成本；包按实际依赖边界独立发布。不要一开始创建大量没有真实消费者的包。 | [Shipping package names](#shipping-package-names) |
| 70 | 候选目录（仅示意）： | [Shipping package names](#shipping-package-names) |
| 71 | - packages/core | [Shipping package names](#shipping-package-names) |
| 72 | - packages/compiler | [Shipping package names](#shipping-package-names) |
| 73 | - packages/template | [Shipping package names](#shipping-package-names) |
| 74 | - packages/mdx | [Shipping package names](#shipping-package-names) |
| 75 | - packages/agent | [Shipping package names](#shipping-package-names) |
| 76 | - packages/cli | [Shipping package names](#shipping-package-names) |
| 77 | - packages/framework-core | [Shipping package names](#shipping-package-names) |
| 78 | - packages/framework-solid | [Shipping package names](#shipping-package-names) |
| 79 | - packages/framework-react | [Shipping package names](#shipping-package-names) |
| 80 | - packages/site | [Shipping package names](#shipping-package-names) |
| 81 | - packages/site-preset-default | [Shipping package names](#shipping-package-names) |
| 82 | - apps/website | [Shipping package names](#shipping-package-names) |
| 83 | - apps/playground | [Shipping package names](#shipping-package-names) |
| 84 | - examples/embedded-solid | [Shipping package names](#shipping-package-names) |
| 85 | - examples/embedded-react | [Shipping package names](#shipping-package-names) |
| 86 | 最终包边界必须通过实际消费者验证。若某能力没有独立版本需求或消费者，先保留在合理的组合包中。 | [Shipping package names](#shipping-package-names) |
| 87 | 独立发布要求：SDK Core、Framework Adapter、Site 产品可以有独立版本和依赖；普通 Docs Site 用户只需安装 Site 产品入… | [Isolated package installs](#isolated-package-installs) |
| 90 | 先完成框架无关 Core、Template、Collection、IR、Markdown/Manifest 输出、无浏览器读取和最小 Agent 操作。以真实组… | [Isolated package installs](#isolated-package-installs), [Content product proof](#content-product-proof) |
| 92 | 在 Foundation 上构建第一个完整产品：SolidJS 2 优先、UI SDK 交互、默认 Preset、导航、搜索、示例、SSG 和性能基准。用它构建… | [Installed Site starter](#installed-site-starter), [UI SDK interaction tests](#ui-sdk-interaction-tests), [Rendering cost](#rendering-cost) |
| 94 | 把 Site 中真正通用的 Solid 集成能力提取成公开、可独立使用的 Framework Adapter；完成自定义路由、布局和嵌入式场景。尽早做 Reac… | [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 96 | 扩展 Vue/Svelte、更多 Sources、Plugins、API Portal、CLI Help、Agent Knowledge 和可能的 Studio… | [Future design decision](#future-design-decision), [API references](#api-references) |
| 98 | - 只安装 Docs SDK Core，不安装任何 Web UI，也能读取、查询、解析和验证文档。 | [Isolated package installs](#isolated-package-installs) |
| 99 | - Docs Site 用户能通过极少配置创建完整、漂亮、可部署的文档网站。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 100 | - Docs Framework 用户能使用自己的路由、布局和 UI，不必接受 Site 默认外观。 | [Embedded Solid application](#embedded-solid-application) |
| 101 | - Site 与 Framework 共享同一套 Template、Collection、IR、Graph 和 Agent 契约。 | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 102 | - SSG 与 SSR 不会形成两套内容语义。 | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 103 | - SolidJS 2 是首发优先实现，并有真实性能基准。 | [Rendering cost](#rendering-cost) |
| 104 | - Docs SDK 自己交付的所有交互式 Web UI 必须基于 UI SDK 构建，充分复用 Behaviors、Primitives、Parts、无障碍、… | [UI SDK interaction tests](#ui-sdk-interaction-tests), [UI review limits](#ui-review-limits) |
| 105 | - Agent 能理解各产品入口、选择正确 API，并从版本化文档获得准确上下文。 | [Installed guidance](#installed-guidance), [Authoring evaluation](#authoring-evaluation) |
| 106 | - npm 安装依赖保持按需，Core 不会意外拉入 Site、DOM 或 UI 运行时。 | [Isolated package installs](#isolated-package-installs) |
| 109 | - Docs SDK 本身只是一套 SDK / Foundation。 | [Shipping package names](#shipping-package-names) |
| 110 | - 面向最终用户的完整产品与 SDK 分开。 | [Shipping package names](#shipping-package-names) |
| 111 | - 首批产品方向是 Docs Site 与 Docs Framework。 | [Shipping package names](#shipping-package-names) |
| 112 | - Docs Site 是首个完整产品，SolidJS 2 优先，UI SDK 构建交互。 | [Installed Site starter](#installed-site-starter), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 113 | - Docs Framework 用于自定义文档应用和嵌入式场景。 | [Embedded Solid application](#embedded-solid-application) |
| 114 | - SSG 是输出模式，不是与 Framework 并列的底层引擎。 | [Static and server delivery](#static-and-server-delivery) |
| 115 | - Site 与 Framework 共享 SDK，不重复实现内容引擎。 | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 116 | - Docs Studio 只作为未来探索。 | [Future design decision](#future-design-decision) |
| 117 | - 产品独立发布，初期可共享 Monorepo。 | [Shipping package names](#shipping-package-names) |
| 118 | - npm Scope 与产品品牌分离。 | [Shipping package names](#shipping-package-names) |
| 120 | - Docs Framework 是否需要独立 npm 产品包，还是先作为 SDK 的 adapter 子路径/组合包。 | [Shipping package names](#shipping-package-names) |
| 121 | - Docs Site 的具体 CLI、命令名和包名。 | [Shipping package names](#shipping-package-names) |
| 122 | - Site 与 Framework 的 Solid Router、SSR 和构建工具边界。 | [Embedded Solid application](#embedded-solid-application), [Static and server delivery](#static-and-server-delivery) |
| 123 | - React Adapter 的最小范围及后续 Vue/Svelte 计划。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope), [Future design decision](#future-design-decision) |
| 124 | - Monorepo 中哪些包应独立发布。 | [Shipping package names](#shipping-package-names) |
| 125 | 最终原则：Docs SDK 提供能力；Docs Framework 让开发者把能力融入自己的应用；Docs Site 让用户无需自己组装，就能得到完整文档产品。 | [Product acceptance criteria](#product-acceptance-criteria) |
| 127 | All interactive Web UI shipped by Docs SDK itself MUST use UI SDK as its primary… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 128 | Use UI SDK's actual Behaviors, Primitives, Parts, state, Actions, composition, k… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 129 | When a capability is missing, first evaluate composing lower-level Behaviors, a … | [UI review limits](#ui-review-limits) |
| 130 | Keep the dependency boundary strict: UI SDK belongs at the Web UI / presentation… | [Isolated package installs](#isolated-package-installs) |
| 131 | Acceptance: no first-party interactive Docs Web UI ships a duplicate behavior im… | [UI review limits](#ui-review-limits) |

## 16. Docs SDK Product Vision and Architecture

[Source](https://chatgpt.com/space/page_bc124294f3fc8191b1e1046274236299) · SHA-256 `618d3740a5332e9ef2d5c10ef7faa25e761c9bd6ed0422f0646b087e75266d3c`

| Source line | Clause or identifying text | Evidence |
| ---: | --- | --- |
| 1 | Docs SDK 是一个独立、通用、Agent-native 的文档基础设施 SDK。它不是 Lenso 平台的子模块，不是原有 Lenso Docs 的简单改… | [Lenso CLI delegation](#lenso-cli-delegation), [Isolated package installs](#isolated-package-installs) |
| 2 | Template 的具体 API、覆盖语义、Agent 操作与首版范围见 Docs SDK Template System 设计。首个实现阶段同时验证 Soli… | [Guarded template editing](#guarded-template-editing) |
| 3 | 目标是重新思考文档作为软件基础设施应该是什么：文档不应只是一组 Markdown 页面或一个网站，而应是一套具有结构、语义、行为、关系、查询和操作能力的系统。开… | [Semantic identity and relations](#semantic-identity-and-relations) |
| 5 | 本产品愿景的底层模型进一步收敛为 Entity、Relation、Context、Operation、Projection 五个基础概念，并围绕不可变 Snap… | [Semantic identity and relations](#semantic-identity-and-relations), [Agent permissions](#agent-permissions) |
| 6 | 产品必须同时做到开箱即用、深度可组合、跨框架、Agent 友好和高性能。SolidJS 2 是首发优先级最高的 Web 实现；核心数据模型与能力从第一天保持框架… | [Installed Site starter](#installed-site-starter), [Agent maintenance tasks](#agent-maintenance-tasks), [External outcome](#external-outcome) |
| 8 | Docs SDK — composable, agent-native documentation infrastructure. | [Isolated package installs](#isolated-package-installs) |
| 9 | 它提供构建、组织、编译、呈现、检索、验证和操作文档系统所需的基础能力。Docs SDK 本身只提供通用能力与可组合契约，不承担唯一的完整网站产品体验。上层由 D… | [Isolated package installs](#isolated-package-installs) |
| 11 | - 不是只负责生成文档网站的静态站点生成器。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application) |
| 12 | - 不是 Fumadocs 的换皮或功能堆叠式竞品。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application) |
| 13 | - 不是只能使用某个 UI 框架、主题或部署平台的封闭方案。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application) |
| 14 | - 不是把所有文档内容强行转换成一种框架专属 JSX 的系统。 | [Projection fidelity](#projection-fidelity) |
| 15 | - 不是为了 Agent 而牺牲普通开发者体验的复杂控制台。 | [No-config Markdown](#no-config-markdown), [Installed guidance](#installed-guidance) |
| 16 | - 不是 Lenso 平台的专用文档模块；产品、默认配置、示例和生态必须服务广泛的外部用户。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 18 | 1. Agent-native：Agent 能理解 SDK、搭建文档、查询文档、修改内容、运行检查并验证结果。 | [Agent permissions](#agent-permissions), [Guarded template editing](#guarded-template-editing) |
| 19 | 2. Composable：文档领域的行为和复杂能力可以像 UI SDK 的 Behaviors 与 Primitives 一样组合。 | [Shared document placements](#shared-document-placements), [Navigation and outline](#navigation-and-outline) |
| 20 | 3. Universal：文档能力不局限于 Web Docs，可以嵌入任意应用和开发者工具。 | [Embedded Solid application](#embedded-solid-application), [Deployment adapters](#deployment-adapters) |
| 21 | 4. Framework-agnostic Core：核心模型、行为和契约不依赖 Solid、React、Vue 或 Svelte。 | [Isolated package installs](#isolated-package-installs) |
| 22 | 5. Solid-first：首发 Web 体验优先 SolidJS 2，争取 Solid 社区采用与贡献。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 23 | 6. Performance-first：编译时完成尽可能多的工作，减少运行时负担，面向大型文档系统。 | [Build cost and RSS](#build-cost-and-rss), [Rendering cost](#rendering-cost) |
| 24 | 7. Excellent by default：默认 Preset 本身就是完整、漂亮、快速、可部署的产品，不要求用户先理解复杂架构。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 25 | 设计原则：Behaviors over Components；Core over Website；Agent-native by Design；Simple t… | [Content product proof](#content-product-proof) |
| 27 | UI SDK 是 Docs SDK 最重要的架构参考之一，但要借鉴设计思想，而不是复制组件 API。 | [Design scope](#design-scope) |
| 28 | 值得学习的地方： | [Design scope](#design-scope) |
| 29 | - 它不只是又一个 Base UI 或 Radix UI。它将交互行为抽象为可组合的 Behaviors，再由 Primitives 组合成完整组件。 | [Design scope](#design-scope) |
| 30 | - Behavior、状态、Actions、Parts 和公开契约让内部能力可理解、可组合、可测试。 | [Navigation and outline](#navigation-and-outline) |
| 31 | - Framework Adapters 将能力接入不同框架，而不是让所有框架共享同一个 UI 运行时。 | [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 32 | - Agent 不仅能阅读文档，还能理解能力、调用接口、操作真实状态并通过测试验证结果。 | [Agent permissions](#agent-permissions), [Guarded template editing](#guarded-template-editing) |
| 33 | - 它同时提供开箱即用组件和构建自定义组件的底层能力。 | [Installed Site starter](#installed-site-starter), [Embedded Solid application](#embedded-solid-application) |
| 34 | - 它通过实际任务、测试和可复现结果展示 Agent 工作流的价值。 | [Agent maintenance tasks](#agent-maintenance-tasks) |
| 35 | Docs SDK 必须找到文档领域自己的 Behavior 和 Primitive 抽象。不要把 UI 的 Popup、Selection 等概念机械映射成文档… | [Navigation and outline](#navigation-and-outline), [Shared document placements](#shared-document-placements) |
| 37 | - UI SDK: https://ui-sdk.dev/ | [Design scope](#design-scope) |
| 38 | - Repository: https://github.com/vercel-labs/ui | [Design scope](#design-scope) |
| 39 | - Docs site architecture: https://github.com/vercel-labs/ui/blob/main/contributi… | [Design scope](#design-scope) |
| 41 | Behaviors 是 Docs SDK 的基础能力单元。每个 Behavior 应有清晰职责、输入输出、状态（如适用）、Actions、错误语义和组合契约。 | [Navigation and outline](#navigation-and-outline) |
| 44 | Content  ·  Parse、Transform、Compose  ·  解析、转换和组合内容 | [Content and inline schema](#content-and-inline-schema), [Projection fidelity](#projection-fidelity), [Fragment authority](#fragment-authority) |
| 45 | Structure  ·  Organize、Group、Scope  ·  组织文档、分组和限定上下文 | [Navigation and outline](#navigation-and-outline), [Collection queries](#collection-queries) |
| 46 | Resolution  ·  Resolve、Reference、Link  ·  解析页面、符号、链接和引用 | [Reference resolution](#reference-resolution), [Dependency resolution](#dependency-resolution) |
| 47 | Navigation  ·  Navigate、Switch、Traverse  ·  浏览结构、切换维度和遍历 | [Navigation and outline](#navigation-and-outline), [Edition resolution](#edition-resolution) |
| 48 | Retrieval  ·  Search、Query、Filter  ·  检索、过滤和结构化查询 | [Search interaction](#search-interaction), [Collection queries](#collection-queries) |
| 49 | Validation  ·  Validate、Diagnose、Trace  ·  校验、诊断、来源追踪和影响分析 | [Documentation contracts](#documentation-contracts), [Located facts](#located-facts) |
| 50 | 候选 API 名称尚未定案。最终设计必须验证：Behavior 能否脱离 Web UI 独立使用；能否组合而不形成隐式全局依赖；状态和副作用是否显式、可观察、可… | [Isolated package installs](#isolated-package-installs), [Guarded template editing](#guarded-template-editing) |
| 51 | 纯函数式的数据转换、字符串处理和解析工具不必强行包装成 Behavior。只有具有明确状态、操作、生命周期或组合语义的能力才需要更高层抽象。 | [Design scope](#design-scope) |
| 53 | Document Primitive 是由多个 Behaviors 组合而成、具有明确语义、状态、Actions 和 Parts 的高层能力单元。它类似 UI … | [Navigation and outline](#navigation-and-outline) |
| 55 | - State：当前版本、可用版本、默认版本。 | [Edition resolution](#edition-resolution) |
| 56 | - Behaviors：版本解析、版本切换、回退策略。 | [Edition resolution](#edition-resolution) |
| 57 | - Parts：版本选择器、版本标记、版本导航。 | [Host-owned layout](#host-owned-layout) |
| 58 | - Actions：设置版本、获取版本、解析版本。 | [Edition resolution](#edition-resolution) |
| 60 | - DocumentTree：树形结构、分组、展开、选择和遍历。 | [Navigation and outline](#navigation-and-outline) |
| 61 | - DocumentSearch：搜索、过滤、排序、结果定位和上下文。 | [Search interaction](#search-interaction) |
| 62 | - ReferenceExplorer：符号引用、关系跳转、来源追踪。 | [Located facts](#located-facts) |
| 63 | - DocumentTabs：产品、版本、语言和其他维度的切换。 | [Edition resolution](#edition-resolution) |
| 64 | - ContentCollection：内容集合、生命周期和集合级操作。 | [Collection queries](#collection-queries) |
| 65 | - APIReference：API、参数、返回值、示例、版本与源码关联。 | [API references](#api-references) |
| 66 | - Playground：可运行示例、目标框架、依赖和执行状态。 | [Documentation examples](#documentation-examples) |
| 67 | 并非所有文档概念都必须成为 Primitive。简单数据操作仍应保持为普通函数或数据结构。Primitive 的边界必须由真实组合需求决定。 | [Design scope](#design-scope) |
| 71 | Content Source → Parser → Semantic AST → Document IR → Indexes / Graph → Consume… | [Content and inline schema](#content-and-inline-schema), [Projection fidelity](#projection-fidelity) |
| 72 | - MDX 是默认、优先支持的内容编写格式；Markdown 是低门槛基础格式。 | [Plain Markdown](#plain-markdown), [Semantic MDX](#semantic-mdx) |
| 73 | - OpenAPI、TypeScript API 和其他来源通过 Source Adapter 接入。 | [TypeScript declarations](#typescript-declarations), [API references](#api-references) |
| 74 | - Document IR 是 Core、Renderer、Agent、CLI 和其他消费者之间的稳定契约。 | [Content and inline schema](#content-and-inline-schema) |
| 75 | - Renderer 消费统一的文档结构与内容产物引用；框架专属 MDX 保留明确的编译目标与所需投影。 | [Projection fidelity](#projection-fidelity) |
| 76 | - IR 应保留语义、来源、版本、框架、引用和可追溯信息。 | [Located facts](#located-facts) |
| 77 | 不要假设 IR 能将任意框架专属 JSX 自动转换为其他框架。框架相关组件和示例需要明确运行目标。 | [Semantic MDX](#semantic-mdx) |
| 79 | Graph 表达页面、API、符号、代码示例、版本、产品、引用、依赖和来源之间的关系。用途包括查询实体和关系、查找反向引用和失效链接、分析公共 API 修改的影… | [Semantic identity and relations](#semantic-identity-and-relations), [Change attribution](#change-attribution) |
| 80 | Graph 应是可从权威内容和 IR 重建的派生索引，不要求用户手动维护两份事实来源。第一版优先支持显式、可验证的关系；自然语言隐含关系可作为后续辅助能力。 | [Semantic identity and relations](#semantic-identity-and-relations), [Change attribution](#change-attribution) |
| 82 | 保留并通用化 Scope 和 Dimensions：Version、Locale、Product、Framework、Custom Dimensions。Sco… | [Edition resolution](#edition-resolution) |
| 84 | - Source：提供文档内容和元数据。 | [Provider inputs and outputs](#provider-inputs-and-outputs) |
| 85 | - Resolver：解析页面、路由、引用、符号和版本。 | [Reference resolution](#reference-resolution) |
| 86 | - Diagnostics：报告失效引用、缺少内容、错误配置、无效示例和不一致。 | [Documentation contracts](#documentation-contracts) |
| 87 | - Trace：解释页面、API 或查询结果来自哪里、经过哪些转换。 | [Located facts](#located-facts) |
| 89 | MDX 继续作为默认作者体验，但不将其等同于 React。 | [Semantic MDX](#semantic-mdx) |
| 91 | MDX → Semantic AST → Document IR → Framework Renderer | [Semantic MDX](#semantic-mdx) |
| 92 | - 默认语义组件（Callout、Steps、Tabs、CodeBlock 等）映射为框架无关的语义节点。 | [Semantic MDX](#semantic-mdx) |
| 93 | - 各 Renderer 提供对应实现，用户也可注册自定义语义组件。 | [Custom rendering](#custom-rendering) |
| 94 | - 普通 Markdown 内容应尽量跨框架共享。 | [Plain Markdown](#plain-markdown) |
| 95 | - 框架专属 JSX、imports 和交互示例必须标记运行目标，不能承诺自动跨框架转换。 | [Semantic MDX](#semantic-mdx), [Projection fidelity](#projection-fidelity) |
| 96 | - React、Solid、Vue、Svelte 示例分别通过各自工具链构建和验证。 | [Framework-bound examples](#framework-bound-examples) |
| 97 | - 允许框架专属扩展，但不能破坏跨框架内容的基础契约。 | [Semantic MDX](#semantic-mdx) |
| 99 | 采用 Framework-agnostic Core + Solid-first Renderer + Progressive Adapters。 | [Isolated package installs](#isolated-package-installs) |
| 100 | 从第一天起，Core、IR、Behaviors、Primitives、Source 和 Plugin 契约保持框架无关。首发 Web 体验优先 SolidJS … | [Isolated package installs](#isolated-package-installs) |
| 102 | 1. Core framework independence：核心模型和能力不依赖前端框架。 | [Isolated package installs](#isolated-package-installs) |
| 103 | 2. Documentation site runtime adapters：不同框架能运行完整文档站。 | [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 104 | 3. Embedded example adapters：文档站能展示和运行不同框架的代码示例。 | [Framework-bound examples](#framework-bound-examples) |
| 105 | 三者不是同一个问题。首版先做到 Core 独立、Solid 完整、React 最小接入，以及 React/Solid 示例分别构建；不要一开始就承诺所有框架功能… | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope), [Framework-bound examples](#framework-bound-examples) |
| 106 | Node、Bun、Edge/Workers 等运行时是另一条适配维度。构建阶段文件扫描和 MDX 编译，与部署时读取和呈现文档数据应分开设计。 | [Runtime hosts](#runtime-hosts) |
| 108 | SolidJS 2 是默认 Web Renderer 的优先实现，也是争取 Solid 社区关注、用户和贡献者的重要路径。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 110 | - 构建阶段完成尽可能多的 MDX 解析、静态转换、索引和元数据生成。 | [Projection fidelity](#projection-fidelity), [Search interaction](#search-interaction) |
| 111 | - 尽可能输出完整静态 HTML，避免无必要的客户端激活。 | [Static and lazy rendering](#static-and-lazy-rendering) |
| 112 | - 只对需要交互的部分进行 hydration/activation。 | [Static and lazy rendering](#static-and-lazy-rendering) |
| 113 | - 搜索索引按需加载或分片。 | [Search cost and memory](#search-cost-and-memory) |
| 114 | - 代码高亮与示例编译尽量移出页面运行时。 | [Static and lazy rendering](#static-and-lazy-rendering), [Framework-bound examples](#framework-bound-examples) |
| 115 | - 示例按视口和用户交互懒加载。 | [Static and lazy rendering](#static-and-lazy-rendering), [Framework-bound examples](#framework-bound-examples) |
| 116 | - 使用 Solid 的细粒度响应式更新，避免无意义的整树重渲染。 | [Host-owned layout](#host-owned-layout), [Rendering cost](#rendering-cost) |
| 117 | - Core 不依赖浏览器；运行时和构建时职责清晰分离。 | [Isolated package installs](#isolated-package-installs) |
| 118 | 建立真实性能基准：冷启动、开发服务器启动、增量构建、完整构建、页面体积、首屏、交互延迟、搜索性能、内存，以及大型文档系统的规模表现。不能仅凭 Solid 的响应… | [Build cost and RSS](#build-cost-and-rss), [Rendering cost](#rendering-cost), [Search cost and memory](#search-cost-and-memory), [CLI startup timing](#cli-startup-timing) |
| 120 | Agent 是 Docs SDK 的一等消费者和操作者。Agent 能力建立在稳定的 Core API、IR、Graph、Resolver 和 Diagnost… | [Agent permissions](#agent-permissions) |
| 122 | Agent 在开发阶段帮助用户理解项目结构、SDK 版本和可用能力；读取随安装版本发布的文档、Skills 和使用约定；选择 Preset、Behavior、P… | [Installed guidance](#installed-guidance), [Guarded template editing](#guarded-template-editing) |
| 124 | 已构建的文档系统可以为产品中的 Agent 提供页面和 API 的结构化上下文、精确的版本/语言/产品/框架限定、搜索和关系查询、来源追踪、API/符号/代码示… | [Located facts](#located-facts), [Authorized reading](#authorized-reading) |
| 127 | - snapshot()：获取文档系统结构和可用能力。 | [Snapshot inputs](#snapshot-inputs) |
| 128 | - query()：执行结构化查询。 | [Collection queries](#collection-queries) |
| 129 | - act()：执行授权操作。 | [Agent permissions](#agent-permissions) |
| 130 | - inspect()：检查文档对象。 | [Command entry points](#command-entry-points) |
| 131 | - trace()：追踪来源、依赖和关系。 | [Located facts](#located-facts) |
| 132 | Agent Interface 应有统一权限模型、输入输出 Schema、可预测错误、可审计操作和版本兼容策略。开发环境可允许受控写入、生成和验证；线上产品通常… | [MCP wire protocol](#mcp-wire-protocol), [Agent permissions](#agent-permissions) |
| 133 | MCP 可以作为一种 Adapter，而不是 Core 的依赖或唯一 Agent 接口。CLI、SDK API、MCP 和其他 Agent 工具应共享同一套业务… | [MCP wire protocol](#mcp-wire-protocol), [Agent permissions](#agent-permissions) |
| 135 | 借鉴 UI SDK：每个发布版本应能提供与该版本实际 API 匹配的文档、Skills、示例和 Agent 使用说明。Agent 不应默认读取互联网上可能已经过… | [Installed guidance](#installed-guidance) |
| 137 | 插件应有正式扩展点和生命周期，而不是允许随意修改内部对象。 | [Typed extension lifecycle](#typed-extension-lifecycle), [Source authorization](#source-authorization) |
| 141 | Sources  ·  新内容来源 | [Provider inputs and outputs](#provider-inputs-and-outputs) |
| 142 | Parsers / Transformers  ·  解析与转换 | [Semantic MDX](#semantic-mdx), [Custom rendering](#custom-rendering) |
| 143 | Behaviors  ·  新行为 | [Host extension contracts](#host-extension-contracts) |
| 144 | Primitives  ·  新的组合能力 | [Host extension contracts](#host-extension-contracts) |
| 145 | Components  ·  语义组件 | [Custom rendering](#custom-rendering) |
| 146 | Renderers  ·  新渲染器 | [Projection fidelity](#projection-fidelity), [Theme inheritance](#theme-inheritance) |
| 147 | Navigation  ·  导航生成与组织 | [Extension ordering](#extension-ordering), [Navigation and outline](#navigation-and-outline) |
| 148 | Search  ·  搜索实现和索引 | [Search interaction](#search-interaction), [Host extension contracts](#host-extension-contracts) |
| 149 | Dimensions  ·  自定义维度 | [Edition resolution](#edition-resolution) |
| 150 | CLI  ·  扩展命令 | [Trusted operation extensions](#trusted-operation-extensions) |
| 151 | Agent Tools  ·  Agent 可调用工具 | [Trusted operation extensions](#trusted-operation-extensions) |
| 152 | Build Hooks  ·  构建生命周期扩展 | [Typed extension lifecycle](#typed-extension-lifecycle), [Source authorization](#source-authorization) |
| 153 | 插件契约必须明确注册、初始化、执行、清理、错误传播、配置 Schema、版本兼容、冲突处理和安全边界。扩展点应尽量通过公开 API 工作。 | [Typed extension lifecycle](#typed-extension-lifecycle), [Source authorization](#source-authorization) |
| 155 | - Source Adapter：MDX、本地文件、远程数据、OpenAPI、TypeScript 等。 | [Git pins and host permissions](#git-pins-and-host-permissions), [Provider inputs and outputs](#provider-inputs-and-outputs), [TypeScript declarations](#typescript-declarations), [API references](#api-references) |
| 156 | - Framework Adapter：Solid、React、Vue、Svelte 等。 | [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope), [Future design decision](#future-design-decision) |
| 157 | - Runtime Adapter：Node、Bun、Edge/Workers 等。 | [Runtime hosts](#runtime-hosts) |
| 158 | - Output Adapter：HTML、静态站点、嵌入式输出、CLI Help、Agent 数据等。 | [Projection fidelity](#projection-fidelity), [Command entry points](#command-entry-points) |
| 159 | 这些分类是设计方向，最终包边界应由依赖图和真实消费者决定。 | [Shipping package names](#shipping-package-names) |
| 162 | - Preset：完整文档体验预设，组合布局、主题、导航、组件和默认功能。 | [Installed Site starter](#installed-site-starter), [Theme inheritance](#theme-inheritance) |
| 163 | - Content Template：定义可复用的语义章节、内容生成与覆盖规则；Guide、API Reference、Changelog 等使用同一模板合同。… | [Guarded template editing](#guarded-template-editing) |
| 164 | - Component：Callout、CodeBlock、Tabs、Steps、Card、API Parameter 等语义或交互组件。 | [Semantic MDX](#semantic-mdx) |
| 165 | 默认 Preset 必须开箱即用：创建项目后即可获得完整文档站、侧栏、正文、目录、搜索、代码高亮、移动端体验、部署配置和 Agent 可读输出。用户不应为了写几… | [Installed Site starter](#installed-site-starter), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 167 | Docs SDK 默认 Web UI 应大量使用 UI SDK。项目目标之一是成为 UI SDK 在真实大型产品中的高质量最佳实践案例。 | [UI SDK interaction tests](#ui-sdk-interaction-tests), [External outcome](#external-outcome) |
| 169 | - 所有默认 Web UI 的交互式组件优先使用 UI SDK 已有 Behaviors、Primitives 和框架 Adapter。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 170 | - 搜索框、命令面板、侧栏树、Tabs、版本选择器、框架选择器、弹层、对话框和交互表格等，应优先复用 UI SDK 的能力。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 171 | - UI SDK 缺少的特殊能力，优先研究能否组合 Core Behaviors；只有确实不适合时才自研。 | [UI review limits](#ui-review-limits) |
| 172 | - 默认使用官方 Solid Adapter；其他框架 Renderer 使用各自对应的 UI SDK Adapter（在实际支持范围内）。 | [Embedded Solid application](#embedded-solid-application), [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 173 | - 视觉主题与 UI SDK 的无头行为分离，不为改变外观而复制或篡改行为实现。 | [Theme inheritance](#theme-inheritance) |
| 174 | - 通过 UI SDK 的测试与可访问性机制验证交互。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 175 | - 积极向 UI SDK 反馈问题、贡献修复、适配案例和可复用实践。 | [External outcome](#external-outcome) |
| 176 | UI SDK 是 Web 交互层的依赖，不应成为 Docs Core 的依赖。静态内容渲染不需要为了使用 UI SDK 而强行组件化。复用 UI SDK 代码、… | [Isolated package installs](#isolated-package-installs), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 178 | 同一个 Core 应支持多种消费者，不为每种用途维护一套独立文档系统： | [Installed Site starter](#installed-site-starter), [Static and server delivery](#static-and-server-delivery) |
| 179 | 1. Web Documentation：完整文档网站，支持 SSR、SSG、搜索、版本、国际化和交互示例。 | [Installed Site starter](#installed-site-starter), [Static and server delivery](#static-and-server-delivery) |
| 180 | 2. Embedded Documentation：嵌入 IDE、开发者控制台、产品内部帮助中心和应用界面。 | [Embedded Solid application](#embedded-solid-application), [Editor protocol](#editor-protocol) |
| 181 | 3. API & Knowledge Systems：API Portal、组件文档、内部知识库和技术手册。 | [API references](#api-references), [Authorized reading](#authorized-reading) |
| 182 | 4. CLI & Developer Tools：命令帮助、交互式终端帮助、离线文档和工具内说明。 | [Command entry points](#command-entry-points), [Dependency resolution](#dependency-resolution) |
| 183 | 5. Agent Knowledge Infrastructure：结构化知识、检索、引用、版本解析、来源追踪和授权操作。 | [Agent permissions](#agent-permissions), [Located facts](#located-facts) |
| 184 | 用户可以只安装 Core、Source 和所需 Adapter，不需要安装 Solid、CSS、路由或 Web UI。 | [Isolated package installs](#isolated-package-installs) |
| 186 | 继续采用双入口，共享业务实现： | [Lenso CLI delegation](#lenso-cli-delegation) |
| 187 | - Docs SDK 独立入口：候选 docs-sdk 命令及 create-docs-sdk 创建器（包名和最终命令需核验）。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 188 | - Lenso CLI 入口：lenso docs init、lenso docs dev、lenso docs build 等。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 189 | - 两个入口调用同一套 Docs CLI Extension / 命令实现。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 190 | - 普通 Docs SDK 用户无需安装或了解 Lenso CLI。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 191 | - Docs 网站运行时不依赖 CLI。 | [Isolated package installs](#isolated-package-installs) |
| 192 | - Docs CLI 负责命令组织，实际文档业务逻辑属于 Docs SDK。 | [Command entry points](#command-entry-points) |
| 193 | - Lenso CLI 是独立维护的通用 CLI Framework；Core 不感知 Docs，Docs 不应被建模成 Lenso CLI 的内部业务插件。 | [Lenso CLI delegation](#lenso-cli-delegation), [Isolated package installs](#isolated-package-installs) |
| 194 | - 可以复用 Lenso CLI 的命令、工作流、输出和 Agent 接口能力，但 Docs SDK 必须独立发布、独立版本化、独立测试。 | [Lenso CLI delegation](#lenso-cli-delegation), [Isolated package installs](#isolated-package-installs) |
| 198 | create / init  ·  创建项目 | [Scaffold and edit](#scaffold-and-edit) |
| 199 | dev  ·  开发服务器 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 200 | build  ·  构建 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 201 | validate / check  ·  校验内容和配置 | [Documentation contracts](#documentation-contracts) |
| 202 | inspect  ·  查看文档结构、引用、能力和依赖 | [Command entry points](#command-entry-points), [Located facts](#located-facts) |
| 203 | generate  ·  生成 API Reference、索引或其他内容 | [API references](#api-references), [TypeScript declarations](#typescript-declarations) |
| 204 | plugin  ·  插件开发和管理 | [Host extension contracts](#host-extension-contracts), [Extension ordering](#extension-ordering) |
| 205 | CLI 不应复制 Core 的业务逻辑。Agent 也应能通过 JSON 等结构化输出调用命令，避免只为人类设计的终端文本。 | [Command entry points](#command-entry-points), [Agent permissions](#agent-permissions) |
| 207 | Fumadocs 已经是成熟、功能丰富的文档框架。Docs SDK 不应只通过更多主题、更漂亮的页面或更多普通功能来竞争。 | [Excluded scenario](#excluded-scenario) |
| 209 | - 从网站框架转向通用文档能力 SDK。 | [Isolated package installs](#isolated-package-installs) |
| 210 | - 从页面和组件转向可组合的 Behaviors 与 Primitives。 | [Shared document placements](#shared-document-placements) |
| 211 | - 从 Markdown 文本转向具有语义、来源、关系和可查询能力的 Document Model。 | [Semantic identity and relations](#semantic-identity-and-relations) |
| 212 | - 从单一前端运行环境转向框架无关 Core 与独立 Adapters。 | [Isolated package installs](#isolated-package-installs) |
| 213 | - 从 Agent 读取 Markdown 转向 Agent 能理解、查询、验证和受控操作文档系统。 | [Agent permissions](#agent-permissions) |
| 214 | - 从手动维护页面和示例转向结构化关系、诊断和影响分析。 | [Change attribution](#change-attribution) |
| 215 | - 从只服务 Web Docs 转向嵌入式、CLI、API 和 Agent 知识场景。 | [Embedded Solid application](#embedded-solid-application), [Command entry points](#command-entry-points), [API references](#api-references) |
| 216 | - 从默认运行时负担较重的交互转向 Solid-first、编译时优先和可量化性能。 | [Rendering cost](#rendering-cost) |
| 217 | Headless Core、Markdown 输出、LLM 友好内容和 MCP 等能力在现有文档生态中已经存在，因此这些单项功能不能作为唯一卖点。差异必须通过完… | [Historical comparisons](#historical-comparisons) |
| 219 | Vercel 生态关注是合理的产品目标，但不能把被收购当作架构前提或商业计划。收购可能性无法在当前阶段可靠量化。 | [External outcome](#external-outcome) |
| 220 | 更有价值的目标是让 Vercel、UI SDK、Solid 社区和其他开发者项目愿意实际采用： | [External outcome](#external-outcome) |
| 221 | - 提供 React/Next.js 的真实接入路径，降低 Vercel 生态的试用门槛。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 222 | - 保持部署平台中立，不强制绑定 Vercel。 | [Deployment adapters](#deployment-adapters) |
| 223 | - 做出高质量 Solid-first 默认体验，成为 Solid 社区可见的基础设施项目。 | [UI SDK interaction tests](#ui-sdk-interaction-tests), [External outcome](#external-outcome) |
| 224 | - 把 UI SDK 用在真实产品中，提交反馈、测试和贡献。 | [UI SDK interaction tests](#ui-sdk-interaction-tests), [External outcome](#external-outcome) |
| 225 | - 提供从现有文档系统逐步采用的路径，不要求先全面迁移。 | [Gradual adoption](#gradual-adoption) |
| 226 | - 用公开、可复现的测试证明 Agent 完成任务的正确率、调用成本和维护效率。 | [Historical comparisons](#historical-comparisons) |
| 227 | - 争取外部项目真实使用、社区贡献和长期维护者，而不仅是社交媒体关注。 | [External outcome](#external-outcome) |
| 228 | 一个重要的样板用户类型是多框架 SDK 或组件库：它们需要维护共享概念、不同框架的安装方式、API 差异、运行示例、版本和 Agent 文档。Docs SDK … | [Software upgrade impact](#software-upgrade-impact), [Documentation examples](#documentation-examples), [External outcome](#external-outcome) |
| 230 | 建立可重复的性能和正确性测试，而不是只使用主观感受。 | [Build cost and RSS](#build-cost-and-rss) |
| 232 | - CLI 与开发服务器启动时间。 | [CLI startup timing](#cli-startup-timing) |
| 233 | - 首次构建和增量构建时间。 | [Build cost and RSS](#build-cost-and-rss) |
| 234 | - 大型文档集合的内存占用。 | [Build cost and RSS](#build-cost-and-rss) |
| 235 | - 页面 HTML 与客户端 JS 体积。 | [Rendering cost](#rendering-cost) |
| 236 | - 首屏和交互响应时间。 | [Rendering cost](#rendering-cost), [Search cost and memory](#search-cost-and-memory) |
| 237 | - 搜索索引加载、查询延迟和内存。 | [Search cost and memory](#search-cost-and-memory) |
| 238 | - 示例编译、加载和执行成本。 | [Documentation examples](#documentation-examples) |
| 239 | - SSR/SSG 输出正确性。 | [Static and server delivery](#static-and-server-delivery), [Embedded Solid application](#embedded-solid-application) |
| 241 | - 多版本、多语言、多框架的解析正确性。 | [Edition resolution](#edition-resolution) |
| 242 | - 链接、引用和符号解析正确性。 | [Reference resolution](#reference-resolution) |
| 243 | - 示例在目标框架中的编译与运行正确性。 | [Framework-bound examples](#framework-bound-examples), [Documentation examples](#documentation-examples) |
| 244 | - Agent 查询是否返回正确版本、框架和来源。 | [Located facts](#located-facts) |
| 245 | - 修改影响分析是否能发现显式依赖问题。 | [Change attribution](#change-attribution) |
| 246 | - 无障碍、键盘导航和 UI SDK 行为一致性。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 247 | 测试应覆盖小型普通文档站和大型复杂 SDK 文档站。性能优化不能以牺牲内容正确性、可访问性或开发体验为代价。 | [Build cost and RSS](#build-cost-and-rss), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 250 | - 先明确 Template、Collection、Section、Override、Source、Renderer 与 Agent Operation 的最小… | [Guarded template editing](#guarded-template-editing) |
| 251 | - 定义 Document IR、Graph、Scope、Dimensions 和 Diagnostics。 | [Semantic identity and relations](#semantic-identity-and-relations), [Edition resolution](#edition-resolution) |
| 252 | - 明确同步/异步 API、生命周期、错误、取消、缓存和版本兼容策略。 | [Extension ordering](#extension-ordering), [Snapshot inputs](#snapshot-inputs), [Incremental parity](#incremental-parity) |
| 253 | - 通过真实场景验证 API，而不是先拆几十个包。 | [Isolated package installs](#isolated-package-installs), [Content product proof](#content-product-proof) |
| 255 | - 实现最小框架无关 Document Core，贯通 Template、Collection、稳定身份、章节补丁与整页替换。 | [Content product proof](#content-product-proof), [Projection fidelity](#projection-fidelity) |
| 256 | - 从同一解析结果输出 Solid HTML、Markdown 和 Manifest；任意框架专属 MDX 使用目标产物及显式文本投影。 | [Content product proof](#content-product-proof), [Projection fidelity](#projection-fidelity) |
| 257 | - 实现切片所需的 Source、Resolver、Dimensions 与 Diagnostics，用 SolidJS 2 和 UI SDK 展示真实文档样本… | [Provider inputs and outputs](#provider-inputs-and-outputs), [Reference resolution](#reference-resolution), [Edition resolution](#edition-resolution) |
| 258 | - 同时交付无 DOM 的章节读取、模板 inspect、含验证的 plan 与单配置文件 apply，并提供相应版本的使用说明。 | [Guarded template editing](#guarded-template-editing), [Heading reads](#heading-reads) |
| 260 | - 使用 SolidJS 2 实现默认 Renderer。 | [Installed Site starter](#installed-site-starter) |
| 261 | - 默认 Web UI 大量使用 UI SDK。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 262 | - 实现高质量默认 Preset、主题、搜索、导航和代码示例。 | [Installed Site starter](#installed-site-starter), [Search interaction](#search-interaction) |
| 263 | - 实现 SSR/SSG、增量构建、按需加载和性能基准。 | [Build cost and RSS](#build-cost-and-rss), [Rendering cost](#rendering-cost) |
| 265 | - 建立随版本发布的 Skills 和文档。 | [Installed guidance](#installed-guidance) |
| 266 | - 提供 snapshot、query、inspect、trace 等 Agent 接口。 | [Agent permissions](#agent-permissions), [Located facts](#located-facts) |
| 267 | - 实现 CLI 的 JSON 输出和结构化诊断。 | [Command entry points](#command-entry-points) |
| 268 | - 让 Agent 能从空项目搭建、修改和验证文档。 | [Scaffold and edit](#scaffold-and-edit) |
| 270 | - 完成 React/Next.js 的真实接入。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 271 | - 支持 React 和 Solid 的交互示例分别构建、展示和测试。 | [Documentation examples](#documentation-examples) |
| 272 | - 根据采用需求扩展 Vue、Svelte 和其他 Adapter。 | [Future design decision](#future-design-decision) |
| 273 | - 增加 OpenAPI、TypeScript 等 Source。 | [API references](#api-references), [TypeScript declarations](#typescript-declarations) |
| 274 | - 开放 Plugin API。 | [Extension ordering](#extension-ordering) |
| 276 | - Embedded Documentation。 | [Embedded Solid application](#embedded-solid-application) |
| 277 | - CLI Help。 | [Command entry points](#command-entry-points) |
| 278 | - API Portal。 | [API references](#api-references) |
| 279 | - Agent Knowledge Infrastructure。 | [Agent permissions](#agent-permissions) |
| 280 | - 自定义 Renderer 和更多输出 Adapter。 | [Projection fidelity](#projection-fidelity), [Theme inheritance](#theme-inheritance) |
| 281 | 不要为了路线图而过早实现所有消费者；先让 Core 和 Solid-first Web Docs 的完整路径真正优秀。 | [Design scope](#design-scope) |
| 283 | 首个样板采用共享模板的组件文档，覆盖默认生成、局部补丁、自定义顺序、整页替换和真实 editions，同时生成 Solid HTML、Markdown 与 Ma… | [Guarded template editing](#guarded-template-editing), [Edition resolution](#edition-resolution) |
| 285 | 1. 首个切片：Agent 能否从空项目搭建最小完整文档站并完成一次共享模板重排。 | [Scaffold and edit](#scaffold-and-edit) |
| 286 | 2. 首个切片：普通开发者能否不理解 Core，就快速使用默认 Preset。 | [No-config Markdown](#no-config-markdown) |
| 287 | 3. 首个切片：开发者能否读取文档与章节，而不安装任何 Web UI。 | [Isolated package installs](#isolated-package-installs), [Heading reads](#heading-reads) |
| 288 | 4. 首个切片及首版稳定阶段：Solid 用户能否获得自然的开发体验，并通过真实性能测量验证。 | [Rendering cost](#rendering-cost), [External outcome](#external-outcome) |
| 289 | 5. 第二个 Web Adapter 阶段：React 项目能否通过 Adapter 使用同一套核心能力。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 290 | 6. 示例生态扩展阶段：React 与 Solid 的示例是否能分别构建、展示和验证。 | [Documentation examples](#documentation-examples) |
| 291 | 7. 首个切片：Agent 能否准确读取指定 edition 和来源的文档，缺失组合是否有明确结果。 | [Located facts](#located-facts), [Edition resolution](#edition-resolution) |
| 292 | 8. 首个切片：Agent 能否 inspect 模板、预览和验证候选变更，并使用 revision 前提修改一个共享配置文件。 | [Guarded template editing](#guarded-template-editing) |
| 293 | 9. 首版稳定与来源扩展阶段：公共 API 修改后，Diagnostics 能否发现相关页面、引用和示例问题。 | [Software upgrade impact](#software-upgrade-impact) |
| 294 | 10. 首个切片及首版稳定阶段：默认 Web 交互是否使用 UI SDK，并通过相应键盘、焦点与无障碍验证。 | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 295 | 11. 首版稳定阶段：不同规模语料是否具有可重复的构建、运行和搜索性能数据。 | [Build cost and RSS](#build-cost-and-rss), [Search cost and memory](#search-cost-and-memory) |
| 296 | 12. 迁移工具阶段：现有站点是否具有保留身份、来源和内容语义的渐进接入路径。 | [Gradual adoption](#gradual-adoption), [Excluded scenario](#excluded-scenario) |
| 299 | - Docs SDK 是独立项目和独立 Space，与 Lenso Docs 区分，不归入 Lenso 平台。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 300 | - 产品目标是下一代通用文档基础设施，而不是简单的 Fumadocs 替代品。 | [Isolated package installs](#isolated-package-installs) |
| 301 | - Agent-native、可组合 SDK、通用用途和性能是核心原则。 | [Agent maintenance tasks](#agent-maintenance-tasks), [Shared document placements](#shared-document-placements), [Build cost and RSS](#build-cost-and-rss) |
| 302 | - 学习 UI SDK 的 Behaviors、Primitives、跨框架和 Agent 设计思想。 | [Navigation and outline](#navigation-and-outline), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 303 | - Core 从第一天保持框架无关。 | [Isolated package installs](#isolated-package-installs) |
| 304 | - SolidJS 2 优先作为默认 Web 实现，并重视 Solid 社区。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 305 | - 默认 Web UI 大量使用 UI SDK，争取成为高质量最佳实践项目。 | [UI SDK interaction tests](#ui-sdk-interaction-tests), [External outcome](#external-outcome) |
| 306 | - 保留 Docs SDK 独立 CLI 与 lenso docs 双入口，共享实现；普通用户不必安装 Lenso CLI。 | [Lenso CLI delegation](#lenso-cli-delegation) |
| 307 | - 网站运行时不依赖 CLI。 | [Isolated package installs](#isolated-package-installs) |
| 308 | - 默认 Preset 必须开箱即用，不能把 SDK 灵活性转嫁成用户的配置负担。 | [Installed Site starter](#installed-site-starter) |
| 309 | - 不绑定单一部署平台，也不以收购为架构前提。 | [Deployment adapters](#deployment-adapters) |
| 311 | - Behaviors 与 Primitives 的最终 API、状态模型和组合规则。 | [Navigation and outline](#navigation-and-outline), [Edition resolution](#edition-resolution) |
| 312 | - Document IR 的精确 Schema、序列化与兼容策略。 | [Native file versioning](#native-file-versioning) |
| 313 | - Graph 的索引边界、增量更新和持久化策略。 | [Semantic identity and relations](#semantic-identity-and-relations), [Incremental parity](#incremental-parity) |
| 314 | - MDX 语义组件与框架专属 JSX 的边界。 | [Semantic MDX](#semantic-mdx) |
| 315 | - Solid SSR/SSG、客户端激活和构建系统的实现。 | [Static and lazy rendering](#static-and-lazy-rendering), [Static and server delivery](#static-and-server-delivery) |
| 316 | - React/Next.js Adapter 的最小可行范围。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 317 | - 插件隔离、生命周期、安全性和版本兼容。 | [Typed extension lifecycle](#typed-extension-lifecycle), [Source authorization](#source-authorization) |
| 318 | - Agent Interface 的权限、审计和操作契约。 | [Agent permissions](#agent-permissions) |
| 319 | - 最终 npm 包边界、命令名称和发布策略。 | [Shipping package names](#shipping-package-names) |
| 320 | 包名、API 名称和目录结构目前均为设计候选，不应在未验证前视为最终决定。 | [Shipping package names](#shipping-package-names) |
| 322 | Docs SDK 的成功不以功能数量或单次社交传播数据衡量，而以真实采用和持续价值衡量： | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 323 | - 新用户能快速创建并部署高质量文档。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 324 | - 高级用户能只使用所需能力，构建非 Web Docs 产品。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application) |
| 325 | - Solid 社区愿意采用、反馈和贡献。 | [External outcome](#external-outcome) |
| 326 | - UI SDK 社区认可其作为真实、高质量的使用案例。 | [External outcome](#external-outcome) |
| 327 | - Agent 能够可靠地构建、理解、查询和维护文档。 | [Agent maintenance tasks](#agent-maintenance-tasks) |
| 328 | - 多框架项目能显著减少内容、示例和 API 维护成本。 | [External outcome](#external-outcome) |
| 329 | - 性能和正确性有公开、可复现的证据。 | [Build cost and RSS](#build-cost-and-rss), [Rendering cost](#rendering-cost) |
| 330 | - 外部项目能够渐进接入并长期升级。 | [External outcome](#external-outcome) |
| 331 | 最终愿景：Docs SDK 不是一个固定的文档网站，而是一套让开发者和 Agent 能够构建任何文档体验的通用基础设施。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application) |
| 333 | First-party Docs SDK Web UI MUST be built with UI SDK. This is a mandatory archi… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 334 | Docs Site, the official Framework UI integration, default themes, navigation/sea… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 335 | - Use the actual UI SDK Behaviors, Primitives, Parts, state, Actions and composi… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 336 | - Reuse its keyboard navigation, focus management, accessibility semantics, over… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 337 | - Do not build parallel Docs-specific interactive primitives when UI SDK already… | [UI review limits](#ui-review-limits) |
| 338 | - For gaps, first investigate composition, lower-level Behaviors, adapters/exten… | [UI review limits](#ui-review-limits) |
| 339 | - Docs may own its visual identity, layout and styling; UI SDK should own the in… | [Theme inheritance](#theme-inheritance) |
| 340 | - This requirement applies to first-party UI. Framework consumers that deliberat… | [Embedded Solid application](#embedded-solid-application) |
| 341 | Dependency boundary: UI SDK is a Web UI / presentation-layer dependency only. Do… | [Isolated package installs](#isolated-package-installs) |

## 17. Docs SDK — Architecture & DX Refactor RFC (2026-11-28)

[Source](https://chatgpt.com/space/page_2946e265e30c81919b696e674c16c985) · SHA-256 `a914f0ebb586f8b44cce97a6269089efeb557882de712e2bf6c1152acee1d69e`

| Source line | Clause or identifying text | Evidence |
| ---: | --- | --- |
| 1 | 状态：架构与 DX 重构提案（RFC），供下一轮实现前评审。 本文记录当前源码审计结果与建议方向；不代表所有包名、API 名称和迁移细节已经冻结，也不授权无差别… | [Historical record](#historical-record) |
| 2 | 源码基线： LioRael/docs-sdk 的 main，commit dd3dd53e7c8322519a6f38605a027d3b2b036800（20… | [Historical record](#historical-record) |
| 4 | 当前最大问题不是 Core 能力不足，而是已经存在的领域能力没有被组织成清晰、低摩擦、可独立采用的产品与公共 API。Docs SDK 的产品分层停留在设计文档… | [Product acceptance criteria](#product-acceptance-criteria) |
| 5 | 因此不应继续堆叠零散功能，也不应重写已有语义内核。下一轮重点应是：公共 API 收敛、配置 DX、产品边界落实、Solid 职责拆分，以及用真实消费者验证。 | [Product acceptance criteria](#product-acceptance-criteria) |
| 10 | @docs-sdk-dev/core  ·  框架无关的文档模型、Template、Compiler、Reader、Semantic Model 与内容能力 | [Semantic identity and relations](#semantic-identity-and-relations) |
| 11 | @docs-sdk-dev/typescript  ·  TypeScript Source Provider | [TypeScript declarations](#typescript-declarations) |
| 12 | @docs-sdk-dev/openapi  ·  OpenAPI Provider 与 API Reference Preset | [API references](#api-references) |
| 13 | @docs-sdk-dev/cli  ·  项目宿主、命令行、操作、开发服务器和构建编排 | [Command entry points](#command-entry-points) |
| 14 | @docs-sdk-dev/solid  ·  Solid 2 静态网站构建、渲染、交互与组件参考 Preset | [Theme inheritance](#theme-inheritance), [Shipping package names](#shipping-package-names) |
| 15 | create-docs-sdk  ·  项目创建器 | [Scaffold and edit](#scaffold-and-edit) |
| 17 | - packages/cli/src/project.ts 将项目配置入口硬编码为 content/project.ts；内部 ProjectDefinitio… | [Root project configuration](#root-project-configuration) |
| 18 | - content/project.ts 同时承担 collections、providers、site、redirects、contracts、dimensi… | [Root project configuration](#root-project-configuration) |
| 19 | - registerCollection() 位于 CLI 的 project host 中，并被 Starter / 项目配置导入；但 Core 已经提供 d… | [Root project configuration](#root-project-configuration) |
| 20 | - packages/solid/src/index.ts 暴露 buildSite()，内部负责 Vite SSR/客户端构建、示例 chunk、主题、CSS… | [Shipping package names](#shipping-package-names), [Embedded Solid application](#embedded-solid-application) |
| 21 | - packages/cli/src/web.ts 动态加载 @docs-sdk-dev/solid 以生成 Web 输出；CLI 将 Solid 作为可选 p… | [Shipping package names](#shipping-package-names), [Embedded Solid application](#embedded-solid-application) |
| 22 | - 当前没有独立、公开的 Docs Framework 包/API。Solid 的 SiteTheme 只开放 Header、Sidebar、Outline、F… | [Shipping package names](#shipping-package-names), [Embedded Solid application](#embedded-solid-application) |
| 23 | 这不是说当前 Solid 代码质量不好，而是它同时承载了两种不同产品职责。 | [Historical record](#historical-record) |
| 26 | - Semantic Model：Entity、Relation、Context、Variant、Provenance、Semantic Index / Rea… | [Semantic identity and relations](#semantic-identity-and-relations) |
| 27 | - Semantic Composition：composeView()、include/reference、slot overrides、revision p… | [Shared document placements](#shared-document-placements), [Fragment authority](#fragment-authority) |
| 28 | - Document View 的基础类型与组合入口：DocumentView、composeView()。 | [Shared document placements](#shared-document-placements), [Fragment authority](#fragment-authority) |
| 29 | - Collection Query、Provider、Content Model、Source-preserving 编辑、Revisioned Store、… | [Collection queries](#collection-queries), [Provider inputs and outputs](#provider-inputs-and-outputs) |
| 30 | 现有 examples/content、examples/blog、examples/editor 和 examples/react 已经证明同一套 Core … | [Content product proof](#content-product-proof), [Blog archive and feed](#blog-archive-and-feed) |
| 31 | 重要判断： Semantic Composition 不是“还没实现”；它已有核心实现。Document View 也不是空白，但当前的 DocumentVie… | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 32 | 下一步应在已有 API 上迭代，并用真实消费者验证，而不是重新发明第二套模型。 | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 35 | 负责通用、框架无关的文档与内容基础设施：Document / Content Model、Semantic Model、Identity / Context /… | [Isolated package installs](#isolated-package-installs) |
| 36 | Core 不依赖 Solid、React、DOM、CSS、Web Router、Site UI 或部署平台。普通 Markdown 仍然是最简单的一等体验，不要… | [Isolated package installs](#isolated-package-installs) |
| 38 | 让开发者将 Docs SDK 集成进已有应用，提供 Framework Adapters、Headless Document Parts / Behaviors… | [Embedded Solid application](#embedded-solid-application), [Authorized reading](#authorized-reading) |
| 39 | Framework 用户保留自己的 Router、Layout、Authentication、Data Loading、Design System 和 UI，不… | [Embedded Solid application](#embedded-solid-application), [Authorized reading](#authorized-reading) |
| 41 | 面向大多数开发者，提供开箱即用的文档网站：默认布局、Sidebar、TOC、Search、MDX、版本/语言切换、示例、SEO、Sitemap、主题、部署、Ag… | [Installed Site starter](#installed-site-starter) |
| 43 | CLI 负责命令组织、项目发现、开发/构建编排、Agent Operation 入口；业务语义留在 Core / 对应产品层。Core 用户不应为了读取或组合文… | [Command entry points](#command-entry-points), [Agent permissions](#agent-permissions) |
| 44 | 依赖方向：Docs Site → Docs Framework Adapter → Docs SDK Core。Framework 不依赖 Site；Core … | [Isolated package installs](#isolated-package-installs) |
| 46 | 建议先落实逻辑边界，再根据真实消费者决定哪些包独立发布： | [Shipping package names](#shipping-package-names) |
| 49 | @docs-sdk-dev/core  ·  通用 Foundation | [Isolated package installs](#isolated-package-installs) |
| 50 | @docs-sdk-dev/typescript  ·  TypeScript Provider | [TypeScript declarations](#typescript-declarations) |
| 51 | @docs-sdk-dev/openapi  ·  OpenAPI Provider | [API references](#api-references) |
| 52 | @docs-sdk-dev/cli  ·  通用 CLI / Agent Host | [Command entry points](#command-entry-points) |
| 53 | @docs-sdk-dev/solid 或 @docs-sdk-dev/framework-solid  ·  Solid Framework Integrat… | [Embedded Solid application](#embedded-solid-application) |
| 54 | @docs-sdk-dev/site  ·  完整 Docs Site 产品 | [Installed Site starter](#installed-site-starter) |
| 55 | create-docs-site  ·  Docs Site 创建器 | [Scaffold and edit](#scaffold-and-edit), [Shipping package names](#shipping-package-names) |
| 56 | 包名是候选。可以评估把现有 @docs-sdk-dev/solid 收敛为 Framework Adapter，再把 Site 构建与默认 UI 移入新 Sit… | [Shipping package names](#shipping-package-names) |
| 58 | 建议将主配置入口改为根目录 docs.config.ts，而不是 content/project.ts。 这是项目级配置，不应放在内容目录中，也不应由 CLI … | [No-config Markdown](#no-config-markdown), [Root project configuration](#root-project-configuration) |
| 60 | 1. 配置文件可选。普通 Markdown 项目无需配置文件即可运行；默认发现 content/pages，使用合理默认值。 | [No-config Markdown](#no-config-markdown), [Root project configuration](#root-project-configuration) |
| 61 | 2. 根目录 docs.config.ts 是唯一清晰的项目配置入口；提供公开的 DocsConfig 类型与 defineConfig()，完整支持 IDE … | [Root project configuration](#root-project-configuration) |
| 62 | 3. 配置只描述项目策略和扩展，不暴露宿主内部的 compile、registerCollection、缓存包装等实现。 | [Root project configuration](#root-project-configuration) |
| 63 | 4. 配置应保持小而稳定；大型项目将 Collection、Provider、Template 拆到独立模块，避免把所有业务塞进配置文件。 | [Root project configuration](#root-project-configuration) |
| 64 | 5. 页面、Collection、Provider 尽可能按约定自动发现；显式注册作为高级覆盖，而不是所有项目的必需步骤。 | [Root project configuration](#root-project-configuration) |
| 65 | 6. CLI 不再把配置文件路径和定义类型硬编码在 project.ts；配置加载器和公共契约独立于 CLI 内部实现。 | [Root project configuration](#root-project-configuration) |
| 66 | 7. 保留旧 content/project.ts 的过渡兼容与迁移诊断，不立即破坏现有项目。 | [Root project configuration](#root-project-configuration) |
| 67 | 最小 Site 配置体验示意（API 草案，导入路径和字段尚未冻结）： | [Root project configuration](#root-project-configuration) |
| 83 | 默认内容目录、页面发现、常规 Collection / Provider 发现不应要求用户在这里重复声明。对于 Core-only 或自定义 Framework… | [Root project configuration](#root-project-configuration) |
| 100 | 简单项目只需要 content/pages。只有需要自定义集合、来源或模板时才增加对应目录；只有定制 Site 外观时才需要 site/。 | [No-config Markdown](#no-config-markdown), [Root project configuration](#root-project-configuration) |
| 102 | 开发者应能在已有 Solid 应用里，以自然的方式使用 Docs SDK，例如在自己的页面中挂载一个 Document View / Search / Navi… | [Embedded Solid application](#embedded-solid-application) |
| 112 | 这是目标体验示意，不是已存在 API。真正的 Framework API 应提供可组合的 headless primitives / behaviors / p… | [Embedded Solid application](#embedded-solid-application) |
| 114 | - 保留当前 composeView()、Fragment、include/reference、slot、revision pin、dependency rec… | [Fragment authority](#fragment-authority) |
| 115 | - 将 Document View 从“组合函数输入”逐步发展为明确的 View Runtime：选择 Document / Fragment / Query，… | [Shared document placements](#shared-document-placements), [Collection queries](#collection-queries) |
| 116 | - 一个权威 Document 可以被多个产品、页面、栏目或嵌入式区域使用；Placement / View 不应要求复制一份 Document，也不能把 ro… | [Shared document placements](#shared-document-placements), [Navigation and outline](#navigation-and-outline) |
| 117 | - 支持 Query-backed Views，例如博客归档、分类页、最新文章、相关内容列表；不要把查询生成的列表伪装成手写文章。 | [Collection queries](#collection-queries), [Blog archive and feed](#blog-archive-and-feed) |
| 118 | - 区分 Snapshot-pinned 的静态内容与明确的 request-time 动态 View；不能把个性化或私有动态数据泄漏到静态产物。 | [Authorized reading](#authorized-reading), [Pinned shards](#pinned-shards) |
| 119 | - 保持 Template（共享结构）、Collection（记录集合）、Fragment（可复用内容）、Reference（语义引用）和 View（消费/呈现… | [Content product proof](#content-product-proof) |
| 120 | - 不要求普通 Markdown 使用完整 Runtime；能力渐进启用，不引入万能 Query DSL 或图数据库作为前置依赖。 | [Plain Markdown](#plain-markdown) |
| 123 | - 定义公共配置类型与加载合同；实现根目录 docs.config.ts 检测、类型化 defineConfig()、默认配置和自动发现。 | [Root project configuration](#root-project-configuration) |
| 124 | - 为 content/project.ts 提供迁移兼容，并更新 Starter / 文档 / Agent Skill。 | [Root project configuration](#root-project-configuration) |
| 125 | - 将 CLI 内部 ProjectDefinition 与项目作者可见的配置合同分开。 | [Root project configuration](#root-project-configuration) |
| 126 | - 将 registerCollection() 的宿主包装留在 CLI 内部，或由加载器自动处理；项目作者只需使用 Core 的 Collection 定义，… | [Root project configuration](#root-project-configuration) |
| 128 | - 把 Solid 通用 Framework 集成与 Site 专属 Vite 构建、默认渲染、搜索、主题、SEO 和部署职责分开。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application) |
| 129 | - 建立独立的 Docs Site 产品入口和 Starter；CLI 对 Site 的构建/开发命令通过产品适配器工作。 | [Scaffold and edit](#scaffold-and-edit) |
| 130 | - 制作一个使用自有 Router / Layout / UI 的嵌入式 Solid 示例，证明 Framework 不依赖 Site。 | [Embedded Solid application](#embedded-solid-application) |
| 131 | - 做 React 最小消费者验证，证明 Core / Framework 合同没有暗中依赖 Solid；不扩展成多框架大工程。 | [React consumer and adapter scope](#react-consumer-and-adapter-scope) |
| 133 | - 用 Docs Site、嵌入式产品帮助、博客/内容归档三个消费者验证 Document View、Query 与 Composition。 | [Shared document placements](#shared-document-placements), [Blog archive and feed](#blog-archive-and-feed), [Embedded Solid application](#embedded-solid-application) |
| 134 | - 将 Query-backed View、Placement、Route / Projection 关系逐步收敛到稳定合同。 | [Collection queries](#collection-queries), [Navigation and outline](#navigation-and-outline), [Projection fidelity](#projection-fidelity) |
| 135 | - 重新整理文档、Agent Skill、测试 SDK 和安装包边界，保证 Core-only、Framework-only、Site 用户各自只承担所需依赖。 | [Installed guidance](#installed-guidance), [Isolated package installs](#isolated-package-installs) |
| 137 | - 只写普通 Markdown 页面，不创建配置文件也能启动开发和构建。 | [No-config Markdown](#no-config-markdown) |
| 138 | - 一份简洁的根目录 docs.config.ts 足以完成常见 Site 配置；复杂 Collection / Provider 不挤进配置大文件。 | [Root project configuration](#root-project-configuration) |
| 139 | - 项目作者无需导入 CLI 的 registerCollection，也无需知道内部 ProjectDefinition / Compiler 包装。 | [Root project configuration](#root-project-configuration) |
| 140 | - Core 可以独立解析、组合、查询、验证和读取，不拉入 Site、DOM、CSS 或前端框架。 | [Isolated package installs](#isolated-package-installs) |
| 141 | - Framework 用户能使用自己的 Router、Layout、UI 和数据加载方式，不依赖 Docs Site。 | [Embedded Solid application](#embedded-solid-application) |
| 142 | - Site 是完整且优秀的默认产品，普通用户不需要理解 Core / Framework 的内部结构。 | [Installed Site starter](#installed-site-starter), [External outcome](#external-outcome) |
| 143 | - Site 与 Framework 使用相同的 Content / Semantic / View 合同，不复制第二套内容引擎。 | [Shared document placements](#shared-document-placements), [Embedded Solid application](#embedded-solid-application) |
| 144 | - 现有 Semantic Composition、Provenance、Snapshot、Editing / Publication 等能力通过迁移保留。 | [Content product proof](#content-product-proof), [Revisioned stores](#revisioned-stores) |
| 145 | - 用真实消费者测试公共 API，而不以包数量、抽象数量或示意代码作为完成标准。 | [Isolated package installs](#isolated-package-installs), [Embedded Solid application](#embedded-solid-application), [Blog archive and feed](#blog-archive-and-feed) |
| 147 | 非目标： 现在不建设完整 CMS / SaaS / Studio，不做大规模 React/Vue/Svelte 矩阵，不重写 Content Model / S… | [Future design decision](#future-design-decision) |
| 149 | - defineConfig() 应来自中立配置入口还是 Site 专属入口；Core-only / Framework-only 项目是否需要同一个项目配置文… | [Root project configuration](#root-project-configuration) |
| 150 | - Collection / Provider 自动发现的边界、命名约定和显式注册方式。 | [Root project configuration](#root-project-configuration) |
| 151 | - 现有 @docs-sdk-dev/solid 是收敛为 Framework Adapter，还是新增 framework-solid 包并平滑迁移。 | [Shipping package names](#shipping-package-names) |
| 152 | - Site 产品包、创建器与 CLI 命令的最终命名和依赖边界。 | [Shipping package names](#shipping-package-names) |
| 153 | - Document View Runtime 的 API 粒度，如何与现有 queryCollection、Reader、Navigation 协作而不形成万… | [Shared document placements](#shared-document-placements), [Collection queries](#collection-queries) |
| 154 | - 配置迁移期间旧 content/project.ts 的兼容期限与弃用策略。 | [Root project configuration](#root-project-configuration), [Future design decision](#future-design-decision) |
| 155 | 最终原则： Docs SDK 提供通用能力；Docs Framework 让开发者把能力融入自己的应用；Docs Site 让用户无需组装就能得到完整文档产品。… | [Product acceptance criteria](#product-acceptance-criteria) |
| 157 | Status: MUST — a cross-cutting architectural constraint, not an optional impleme… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 158 | All interactive Web UI that Docs SDK itself ships or maintains must be built on … | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 160 | - Treat UI SDK as the primary interaction and behavior foundation, not merely a … | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 161 | - Fully leverage its Behaviors, Primitives, Parts, state models, Actions, compos… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 162 | - Prefer composing existing UI SDK capabilities over implementing a parallel Doc… | [UI review limits](#ui-review-limits) |
| 163 | - Do not recreate a UI SDK behavior because a local implementation seems faster … | [UI review limits](#ui-review-limits) |
| 164 | - Keep Docs-specific styling, layout, information architecture and visual identi… | [Theme inheritance](#theme-inheritance) |
| 165 | - If UI SDK does not cover a required interaction, first evaluate composing lowe… | [UI review limits](#ui-review-limits) |
| 166 | - Validate first-party UI against keyboard interaction, focus behavior, accessib… | [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 168 | - Docs SDK Core, Semantic Model, Content Model, Reader, Providers, headless oper… | [Isolated package installs](#isolated-package-installs) |
| 169 | - UI SDK belongs at the Web UI / presentation integration boundary. It must not … | [Isolated package installs](#isolated-package-installs) |
| 170 | - Docs Framework should offer an official UI SDK-backed integration for first-pa… | [Embedded Solid application](#embedded-solid-application), [UI SDK interaction tests](#ui-sdk-interaction-tests) |
| 171 | - Static document content and non-interactive HTML projections do not need to be… | [Static and lazy rendering](#static-and-lazy-rendering) |
| 172 | Acceptance criterion: no first-party interactive Docs Web UI ships a parallel be… | [UI review limits](#ui-review-limits) |

Lines 67–82, 85–99 and 103–111 illustrate candidate configuration, directory and component syntax; see the adjacent config/Framework evidence for the shipping entry points.

## 18. Docs SDK — Consolidated Engineering & Ecosystem Audit (2026-11-27)

[Source](https://chatgpt.com/space/page_1e213ba332d08191b1a52b40ed7914b1) · SHA-256 `b5337e3d568f0b7453694c3840e0eb8bdf309a2183c8b88481b86b6ff0bed5b6`

| Source line | Clause or identifying text | Evidence |
| ---: | --- | --- |
| 2 | 2026-11-27 两轮工程/生态审计的合并记录，供后续实现 Agent 使用。用户明确认可保留两轮讨论、包括 Semantic Composition、Do… | [Historical record](#historical-record) |
| 4 | 已具备六个工作区包（core/reader、typescript、openapi、cli、solid、create-docs-sdk）、模板/章节覆盖、语义索引… | [Historical record](#historical-record) |
| 6 | - Entity factRevision 与 provenanceRevision 分离；同事实不同来源可合并；不同事实冲突、来源排序及稳定序列化。Relat… | [Semantic identity and relations](#semantic-identity-and-relations), [Edition resolution](#edition-resolution), [Documentation contracts](#documentation-contracts) |
| 7 | - Snapshot/Reader：构建从受控输入读取而非 live 文件动态导入与 capture 不一致；声明读取集合、provider revision、… | [Snapshot inputs](#snapshot-inputs), [Pinned shards](#pinned-shards), [Safe file writes](#safe-file-writes), [Incremental parity](#incremental-parity) |
| 8 | - Operation 区分 read、write、host-state/outputs/sources、权限、trusted execution 和幂等保证；… | [Agent permissions](#agent-permissions), [MCP wire protocol](#mcp-wire-protocol), [Guarded template editing](#guarded-template-editing), [Safe file writes](#safe-file-writes) |
| 9 | - Diff/Impact 不能只比较 entity.data；包括关系、章节顺序、内容、provenance、context、route、artifact 和… | [Change attribution](#change-attribution), [Guarded template editing](#guarded-template-editing) |
| 10 | - Provider-first：providers 独立贡献 entities、relations、content、assets、diagnostics，不能… | [Provider inputs and outputs](#provider-inputs-and-outputs), [TypeScript declarations](#typescript-declarations), [API references](#api-references) |
| 11 | - 其他正确性：link resolver 缓存键包含上下文和依赖；setext heading read；真实路径/base path、链接/anchor 和… | [Heading reads](#heading-reads), [Multilingual retrieval](#multilingual-retrieval), [Mounted routes and SEO](#mounted-routes-and-seo), [Reference resolution](#reference-resolution) |
| 13 | - 稳定、简单、可独立使用的 public APIs，逐步披露高级 Runtime；无 CLI/Solid/固定目录/站点配置依赖。独立 parse/norma… | [Isolated package installs](#isolated-package-installs), [Content product proof](#content-product-proof) |
| 14 | - Source/Provider/Store/Projection extension contracts：稳定版本/identity/capabilitie… | [Git pins and host permissions](#git-pins-and-host-permissions), [Provider inputs and outputs](#provider-inputs-and-outputs), [Custom rendering](#custom-rendering), [Projection fidelity](#projection-fidelity) |
| 15 | - Semantic Composition：Fragment 有稳定身份；include/reference/context select/parameter… | [Fragment authority](#fragment-authority), [Guarded template editing](#guarded-template-editing) |
| 16 | - Document View：Document 身份、内容、placement/导航、URL、projection 解耦。一个权威文档可出现在不同产品/栏目、… | [Shared document placements](#shared-document-placements), [Navigation and outline](#navigation-and-outline), [Mounted routes and SEO](#mounted-routes-and-seo) |
| 17 | - Reader/Runtime：统一 snapshot、resolve、query、trace、search、source references，轻量可嵌入，… | [Pinned shards](#pinned-shards), [Located facts](#located-facts), [Collection queries](#collection-queries), [Reader dependency budget](#reader-dependency-budget) |
| 18 | - Agent Operations：新增内容 patch、导航移动、MDX/Block props、source/fragment edits、semanti… | [Agent permissions](#agent-permissions), [Guarded template editing](#guarded-template-editing), [Editor transactions](#editor-transactions) |
| 19 | - Living documentation：code change → missing/stale facts → evidence/impact → pla… | [Software upgrade impact](#software-upgrade-impact), [Fact-level evidence](#fact-level-evidence) |
| 23 | Solid Docs.Provider/Parts/defineTheme/Layout、SidebarLink/Branch、ScopeSwitcher、em… | [Embedded Solid application](#embedded-solid-application), [Theme inheritance](#theme-inheritance) |
| 24 | Navigation scopes/group/folder/flat/hidden/custom、多个 Switcher、custom slot/mobile… | [Navigation and outline](#navigation-and-outline), [Edition resolution](#edition-resolution) |
| 25 | Git mounts/provider/export/lock + sync/restore  ·  可复现 Provider/Source contracts… | [Git pins and host permissions](#git-pins-and-host-permissions) |
| 26 | TypeChecker/tsconfig/真实 symbols/跨文件、源码位置  ·  独立 TS provider、公开 API coverage | [TypeScript declarations](#typescript-declarations) |
| 27 | MDX component registry/editor schema/Agent projection  ·  可扩展 semantic blocks/re… | [Custom rendering](#custom-rendering), [Semantic MDX](#semantic-mdx) |
| 28 | MDX props edit/navigation move/candidate preview  ·  unified operations、source-p… | [Editor transactions](#editor-transactions), [Guarded template editing](#guarded-template-editing) |
| 29 | 多示例、多框架/HTML、iframe/playground/多文件编辑、controlled props、examples tests  ·  通过独立 Ex… | [Documentation examples](#documentation-examples), [Framework-bound examples](#framework-bound-examples) |
| 30 | OpenAPI Try it、CLI discovery/SDK/token/Storybook/code module references  ·  prov… | [API references](#api-references), [TypeScript declarations](#typescript-declarations), [Tool catalog integrations](#tool-catalog-integrations) |
| 31 | Node/Workers SSR + SSG mix、部署 adapters  ·  独立 projection/host delivery mode，按实际需… | [Static and server delivery](#static-and-server-delivery) |
| 32 | 跨进程编译/HTML/index cache、SHA256 校验、作用域失效  ·  新语义依赖图下复用成熟算法并验证影响 | [Incremental parity](#incremental-parity), [Build cost and RSS](#build-cost-and-rss) |
| 33 | Lenso Code source ownership  ·  Configure → Compose → Own，独立于 Lenso CLI 的 source… | [Owned source copies](#owned-source-copies) |
| 34 | 源码参考：Lenso Docs theme guide、sources、plugins、deploy/cache、component-props、new sem… | [Historical record](#historical-record) |
| 36 | Zero/low-config Markdown, beautiful responsive default theme, composable parts a… | [Installed Site starter](#installed-site-starter), [UI SDK interaction tests](#ui-sdk-interaction-tests), [Semantic MDX](#semantic-mdx), [Search interaction](#search-interaction), [Mounted routes and SEO](#mounted-routes-and-seo), [API references](#api-references), [Gradual adoption](#gradual-adoption) |
| 38 | Fumadocs: loader/core/UI/source separation, simple high-level API, customizable … | [Historical comparisons](#historical-comparisons), [Excluded scenario](#excluded-scenario) |
| 39 | Acceptance scenarios: existing Fumadocs without migration; simple Markdown start… | [No-config Markdown](#no-config-markdown), [Provider inputs and outputs](#provider-inputs-and-outputs), [Embedded Solid application](#embedded-solid-application), [Editor protocol](#editor-protocol), [Software upgrade impact](#software-upgrade-impact), [Excluded scenario](#excluded-scenario) |

## Evidence and limitations

The labels below link individual source rows to a behavior, test or explicit remaining boundary. Tests referenced outside the reported commands were inspected as source.

### Agent maintenance tasks

`docs/competitive-maintenance.md` records real agent tasks and their outcomes, costs and comparison conditions. General savings remain unproven.

### API references

`tests/schema-sources.test.ts` compiles reference data; `tests/openapi-try-it.test.ts` exercises a request bound to an OpenAPI operation.

### Build cost and RSS

`docs/thousand-page-build.md` records phased clean, warm and one-page build time and RSS for fixed corpora.

### Content and inline schema

`tests/content-registry.test.ts` validates custom block schemas and registered projections; `tests/content.test.ts` round-trips typed source and inline content.

### Blog archive and feed

`tests/blog-site.spec.ts` opens the published archive and RSS; `tests/collection-view.test.ts` checks count, order, group and page displacement.

### MCP wire protocol

`tests/mcp-client.test.ts` invokes the actual MCP protocol and verifies served entities and tool results. Host permissions are exercised separately in `tests/operations.test.ts`.

### Incremental parity

`tests/semantic-incremental.test.ts`, `tests/source-cache.test.ts` and `tests/projection-cache.test.ts` verify cache invalidation and reuse against changed inputs.

### Located facts

`tests/semantic.test.ts` resolves the requested edition and traces individual props to source lines; `tests/source-references.test.ts` verifies source references.

### Multilingual retrieval

`tests/search.test.ts` and `tests/site-search.test.ts` check Unicode/CJK retrieval and how prose/code enter the search index.

### Command entry points

`tests/commands.test.ts` checks CLI argument-to-operation mapping; `tests/operations.test.ts` verifies declared capabilities.

### CLI startup timing

`scripts/bench-cli-search-memory.mjs` measures fresh CLI help and a verified HTTP response from no-config dev startup across three separate projects.

### CMS source and delivery

`tests/cms-sources.test.ts` tests external CMS records and `tests/audience-feed.test.ts` checks scoped local delivery. Tenancy/billing/managed hosting belong to the application.

### Historical comparisons

`docs/competitive-agent-benchmark.md` and `docs/competitive-maintenance.md` report scoped comparison results. The excluded framework arm was not rerun here.

### Root project configuration

`tests/root-config.test.ts` loads public `docs.config.ts`, discovers providers and collections, prefers explicit registrations and retains legacy diagnostics.

### Content product proof

`tests/content.test.ts` exercises typed projections, contextual fragments in four placements, independent facts and collection views.

### Documentation contracts

`tests/contracts.test.ts` and `tests/project-contract-rules.test.ts` evaluate rules against facts and context, including evidence for failures.

### Custom rendering

`tests/content-registry.test.ts` checks semantic type registration and projections. `tests/installed-theme.test.ts` covers installed presentation overrides.

### Default MCP tools

`packages/cli/src/mcp.ts` selects two local default tools (`docs.context`, `contracts.check`); advanced permissions and remote catalogs have separate tests.

### Product acceptance criteria

`docs/architecture-rfc-acceptance.md` §11 maps the nine user-level criteria to installed and browser consumers.

### Device scope

Physical-device checks are excluded by the user. Chromium IME, persistence and retry are exercised in `tests/editor.spec.ts` and `tests/editor-reconnect.spec.ts`.

### Edition resolution

`tests/general-dimensions.test.ts` shares dimension policy between Site, host and validation; `tests/semantic.test.ts` rejects equally compatible matches.

### Semantic identity and relations

`tests/semantic.test.ts` verifies stable fact/evidence revisions, contextual relation targets, conflict diagnostics and partial shard reads.

### Authoring evaluation

`tests/authoring-eval.test.ts` uses the authoring task grader; `tests/operations.test.ts` checks callable operation schemas and permissions.

### Editor transactions

`tests/block-edit.test.ts` applies exact source edits; `tests/editor.spec.ts` exercises undo, rich text, IME and independent publication in Chromium.

### Scaffold and edit

`scripts/test-pack.ts` builds a fresh scaffold; `tests/workflow.test.ts` validates a shared-template edit and stale-plan recovery.

### Fact-level evidence

`tests/fact-evidence.test.ts` invalidates scoped checks as subject, software, source or observed environment changes.

### Excluded scenario

Excluded from this run by scope. Prior evidence remains at its cited revision.

### Extension ordering

`packages/core/src/extensions.ts` validates extension declarations and dependencies; `tests/navigation-views.test.ts` checks ordering and attributes invalid transforms to their extension.

### External outcome

External outcome. Local implementation and tests do not measure sustained adoption, upstream contribution, aesthetic approval or long-term cost reduction.

### Safe file writes

`tests/apply-safety.test.ts` validates candidate bytes, expected revisions and safe filesystem writes. This does not establish general multi-file ACID.

### Framework-bound examples

`tests/registered-examples.spec.ts` switches registered Solid, React, Vue and Svelte implementations with host context. These are embedded examples.

### Fragment authority

`tests/fragment-edit.test.ts` reviews and applies the selected shared authority; `tests/content.test.ts` checks local overrides and detached references.

### Embedded Solid application

`tests/embedded-solid.spec.ts` opens a document in the application router, searches by keyboard and request-renders the same host-owned panel.

### Future design decision

Explicit future product or open product decision. Existing consumer evidence does not establish delivery of this proposed generalization.

### Local feedback

`tests/documentation-feedback.test.ts` records local gaps and checks redaction on explicit export.

### Host extension contracts

Source 16 lines 138–152 list candidate capabilities. The later [Hybrid RFC](https://chatgpt.com/space/page_8f2bc59bffc881918da0ee401b046d0d) assigns their ownership in §§16.4 and 17.2 (lines 404–433, 490–514). It explicitly allows host code and UI parts to ship separately from the producer extension. The eight candidate rows have these public paths.

| Source 16 line | Public extension and concrete check |
| --- | --- |
| 143 · Behaviors | A consumer can implement behavior using public domain functions and host capabilities. In `tests/fixtures/citation-primitive.ts`, the author's `createCitation` composes `createHeadingBehavior` with an injected citation writer. The `solid-content.test.ts` case calls it and checks the exact formatted citation. This implements Hybrid lines 61–78 and 422–433. |
| 144 · Primitives | The same fixture exports a new `SectionCitation` using the public heading and copy-trigger parts. A separate caller renders the resulting heading and button through Solid SSR without installing a Site, Theme or global component registry. `navigation-host.spec.ts` exercises keyboard behavior and disposal in a browser host. |
| 145 · Components | `defineComponent` and `defineContentType` register producer-owned semantics, schema, projection and optional framework adapter. `content-registry.test.ts` installs `tests/fixtures/content-extension` in a scratch project, builds its block, inline and container types from native, MDX and template inputs, then reads the published text independently. |
| 146 · Renderers | The host overrides a namespaced renderer through its renderer map. The installed-extension regression checks renderer-specific HTML and separately invokes the React reader fixture using the portable projection. The independently supplied runtime renderer stays outside the Reader dependency graph. |
| 147 · Navigation | `defineExtension({ navigation: { transform } })` processes a portable tree per edition. `navigation-views.test.ts` exercises dependencies in order and attributes an invalid destination to the contributing extension. |
| 148 · Search | Hybrid lines 116 and 326 assign the index and query backend to the host. The `extension-search.mjs` fixture opens a pinned publication, writes and reads its own versioned glossary index and injects ranking into `createDocsRuntime({reader,search})`. The returned top result and limit are asserted, a cancelled lookup rejects, and the runtime cannot read the default index through this host. `search-behavior.spec.ts` separately exercises replacement of requests, filters and result selection at the browser surface. |
| 149 · Dimensions | `defineExtension({dimensions})` contributes choices to a scoped registry. The registered-dimensions test in `content-registry.test.ts` exercises inferred choices and invalid values. `search-behavior.spec.ts` mounts an independent platform picker, marks an unavailable target and navigates to the chosen route. |
| 150 · CLI | Hybrid §17.5, lines 575–600, specifies one typed operation shared by CLI and Agent. `operations.test.ts` runs the CLI as a separate process, discovers the project extension with `docs operations --extensions` and dispatches `docs op text.measure '{"text":"third party"}' --extensions --allow read`. The test requires the actual transformed result, 11. The installed command namespace is the operation ID. |

For the related management entry at source 16 line 204, package installation and explicit configuration own registration. `tests/eject.test.ts` copies a selected installed capability and exercises the project's editable replacement. The later RFC (Hybrid lines 512–514) explicitly avoids a mandatory global registry and plugin lifecycle container.

### Visual review

`docs/experience-theme-review/README.md` records theme review. Independent visual approval belongs to the designated reviewer.

### Gradual adoption

`docs/framework-migration-evidence.md` records native results and located blockers for pinned external frameworks. Partial coverage is reported per framework.

### Installed guidance

`tests/packaged-docs.test.ts` locates the version-matched docs and skills; `scripts/test-pack.ts` reads the installed guide.

### Heading reads

`tests/read-heading.test.ts` selects a heading range from indexed content and checks the correct source.

### Change attribution

`tests/impact.test.ts` and `tests/content.test.ts` distinguish changed structure, facts and origins; shared consumers are covered by `tests/workflow.test.ts`.

### Development inspector

`docs/next-generation-architecture.md` describes the development Inspector. `tests/navigation-host.spec.ts` and `tests/reading-layouts.spec.ts` validate shared read surfaces.

### Static and lazy rendering

`tests/hybrid-render.test.ts` validates static output and target loss; `tests/island-host.spec.ts` exercises lifecycle in a host-controlled application.

### Host-owned layout

`tests/reading-layouts.spec.ts` compares a public Site shell and custom embedded layout, preserving host-owned placement and interaction.

### Lenso CLI delegation

`scripts/check-lenso-docs.ts` invokes the installed Lenso host, checks init/build/dev, grant rejection, served HTML and parity with standalone `docs`.

### Typed extension lifecycle

`packages/core/src/extensions.ts` defines registration, dependent execution order and errors. The supported typed hooks are narrower than arbitrary host plugins.

### Design scope

Scope boundary or illustrative API. The corresponding shipped public entry and supported input domain are described in the linked architecture matrix.

### Git pins and host permissions

`tests/git-source.test.ts` captures upstream pins, changes inputs and restores versions. `tests/source-access.test.ts` exercises host grants and cancellation.

### Editor protocol

`tests/lsp.test.ts` exercises position-specific diagnostics, references and contextual help over the LSP transport.

### Agent permissions

`tests/remote-mcp.test.ts` verifies pinned read operations; `tests/operations.test.ts` checks declared effects, permissions, schemas and operation discovery.

### Plain Markdown

`tests/semantic.test.ts` checks plain Markdown creates one document and body section without a required graph or view declaration.

### Semantic MDX

`tests/mdx-components.test.ts` and `tests/hybrid-projections.test.ts` exercise supported components, framework declarations and portable fallback.

### Mounted routes and SEO

`tests/site-mount.spec.ts`, `tests/redirects.test.ts` and `tests/sitemap.test.ts` cover mounted links, redirect destinations and published canonical URLs.

### Moved source replay

`tests/web-cache.test.ts` moves the entire theme directory, clears the Web cache and checks a cold replay against the original renderer, HTML and asset tree.

### Navigation and outline

`tests/navigation-views.test.ts` resolves named trees, explicit contexts, repeated placements and outline anchors; `tests/navigation-host.spec.ts` drives the embedded tree.

### Runtime hosts

`tests/worker-publication.test.ts` exercises local workerd, `tests/vercel-publication.test.ts` runs Node function bundles, and the owner integration runner uses Bun. These checks are specific to those environments.

### Overlay precedence

`tests/overlay.test.ts` checks precedence, conflicts and drift in the upstream revision.

### Owned source copies

`tests/eject.test.ts` verifies owned editable copies. `tests/source-composition.test.ts` composes actual TypeScript and Storybook records with editorial Markdown.

### Isolated package installs

`scripts/test-pack.ts` installs tarballs into isolated Core, Reader, embedded Solid and Site applications and checks which packages resolve.

### Shipping package names

`packages/site/package.json`, `packages/framework-solid/package.json`, `packages/create/package.json` and `scripts/test-pack.ts` fix the actual public package/command names; candidate directory names are illustrative.

### Source authorization

`tests/source-access.test.ts` checks the shared host access policy and cancellation. Trusted application extensions run with host authority.

### Dependency resolution

`tests/documentation-dependency.test.ts` resolves embedded, sidecar and permitted remote data at the actual consuming software installation.

### Durability boundaries

Process-death recovery is covered by `tests/sqlite-store.test.ts` and `tests/interrupted-publication.test.ts`. Physical power loss and distributed filesystem durability require an appropriate environment.

### Historical record

This is a historical checkpoint or past baseline. Its pass counts, versions and publication claims belong to its cited revision.

### Authorized reading

`tests/private-knowledge.test.ts` isolates request-scoped facts; `tests/audience-feed.test.ts` rechecks revoked access before reading publication data.

### Projection fidelity

`tests/projection.test.ts` compares target-specific receipts and preserves unrepresentable source with explicit loss.

### Provider inputs and outputs

`tests/providers.test.ts` captures reads, outputs, asset contents and diagnostics with no corresponding authored document.

### Static and server delivery

`tests/worker-publication.test.ts` and `tests/vercel-publication.test.ts` verify actual local request handlers and static output contracts.

### Collection queries

`tests/collection-view.test.ts` exercises contextual filtering, grouping, pagination and displaced archive entries.

### React consumer and adapter scope

`tests/react-example.test.ts` renders a consumer from published artifacts; a native React Framework package is explicitly deferred by Hybrid Rendering §13 (document 10 L188–192). That later decision accepts an independent React consumer and framework-specific islands for this iteration.

### Reader dependency budget

`scripts/bench-reader-install.mjs` and `docs/next-generation-architecture.md` report the isolated install, bytes and measured import cost, including slower cases.

### Integration recipes

`tests/integration-recipe.test.ts` resolves two independently installed dependencies and rechecks the pinned recipe inputs.

### Reference resolution

`tests/source-references.test.ts` reads located source references; `tests/content.test.ts` reports missing, cyclic, ambiguous and stale pinned reads.

### Replay policy

`tests/snapshot-inputs.test.ts` and `tests/toolchain-snapshot.test.ts` capture implementation/environment inputs. Whether strict replay becomes the default is a policy decision.

### Native file versioning

`tests/content-json.test.ts` covers native format and migrations; `tests/content-registry.test.ts` validates registered types.

### TypeScript declarations

`tests/typescript-sdk-reference.test.ts` resolves exported symbols through TypeScript and retains declaration file and version evidence.

### Search interaction

`tests/site-search.test.ts` checks scoped search records; `tests/search-behavior.spec.ts` exercises input, filters, cancellation and result selection.

### Search cost and memory

`docs/search-lazy-benchmark.md` measures cold search latency. `scripts/bench-cli-search-memory.mjs` measures the GC-adjusted page heap before opening search and after its first real result. This is retained page heap, not a search-only peak.

### Documentation examples

Core registers module exports and contextual variants with `defineExample`. `tests/registered-examples.spec.ts` exercises the registered examples in Markdown, MDX and templates, including static fallbacks and disposal on navigation. Independent multi-file execution and editing are deferred.

### Pinned shards

`tests/semantic.test.ts` verifies subject-scoped shard reads; `tests/content.test.ts` rejects mixed revisions and tests retry.

### Installed Site starter

`scripts/test-pack.ts` installs the creator and Site, creates and builds a two-page project and reads its generated guide. Visual preference requires human judgment.

### Snapshot inputs

`tests/toolchain-snapshot.test.ts` binds inputs and toolchain to project capture; `tests/legacy-publication.test.ts` opens historical releases.

### No-config Markdown

`tests/progressive-start.test.ts` starts a Markdown project and builds it without project configuration.

### Revisioned stores

`tests/sqlite-store.test.ts` exercises competing writers, interruption and restart; `tests/store-conformance.test.ts` checks revision and publication contracts.

### Tool catalog integrations

`tests/storybook-catalog.test.ts`, `tests/code-module-reference.test.ts` and `tests/catalog-sources.test.ts` import maintained catalog formats. Additional third-party tool integrations remain provider-specific.

### Template contracts

`tests/contracts.test.ts` and `tests/workflow.test.ts` enforce template declarations, reviewed source bytes and revision guards; `tests/providers.test.ts` publishes independent facts.

### Theme inheritance

`tests/installed-theme.test.ts` and `tests/framework-theme.test.ts` consume installed theme exports and check inheritance.

### Software upgrade impact

`tests/upgrade-dependency.test.ts` changes a real software API and distinguishes affected examples/documentation and unrelated changes.

### Shared document placements

`tests/content.test.ts` checks four host placements against the selected authentication fragment and publishes a shared sign-in article in Site and blog.

### UI review limits

An exhaustive duplicate-interaction or WCAG/assistive-technology certification has not been established. `docs/architecture-rfc-acceptance.md` §13 documents sampled controls and exceptions.

### Rendering cost

`docs/hybrid-rendering-benchmark.md` compares emitted HTML and JavaScript, hydration and interactive coverage across rendering profiles.

### UI SDK interaction tests

`tests/search-behavior.spec.ts` and `tests/reading-layouts.spec.ts` cover public keyboard/search behavior; `docs/architecture-rfc-acceptance.md` §13 maps interaction ownership and specialized exceptions. This samples first-party controls.

### Deployment adapters

`tests/worker-publication.test.ts` sends requests to the Worker host; `tests/vercel-publication.test.ts` executes local output bundles. Live deployment is external.

### Guarded template editing

`tests/workflow.test.ts` previews a shared edit, rejects a stale revision, applies reviewed bytes and reads the republished outputs.

### Trusted operation extensions

`tests/operations.test.ts` installs a typed `text.measure` operation through a trusted project extension, rejects loading it without code permission, describes its transformed wire schema and dispatches it. The CLI process discovers and dispatches the extension through the public operation ID. Hybrid §17.5 specifies the shared typed operation envelope for CLI, SDK and Agent. The earlier example of a plugin-defined top-level CLI verb has no separate acceptance requirement.
