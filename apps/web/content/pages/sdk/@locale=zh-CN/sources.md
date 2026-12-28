---
description: "接入捕获的输入、发现记录并发布来源事实与资产。"
---

# 连接输入并发现记录

先确定生产端要读取什么。目录中已有完整页面时，使用文件发现和来源视图。输入是结构化数据时，用 Source 提取记录。除记录外，Source 还可以直接返回事实、关系、诊断和资源。发布这些输出的 Source 要登记到项目或扩展的 `sources`。只返回事实的 Source 不会生成文档。记录只有通过 Collection 才会成为页面。

| 职责                             | 资源                                                           |
| -------------------------------- | -------------------------------------------------------------- |
| 描述输入的位置或特定外部连接     | 连接，例如就近放置的 `.connection.ts` 或可追踪的 HTTP 来源声明 |
| 枚举项目捕获中符合条件的资源     | 文件发现或适配器的 `discover` 函数                             |
| 提取有类型的数据并记录出处       | 来源（Source）                                                 |
| 生成编译事实、关系、发现项或资源 | 来源（Source）                                                 |
| 选择记录，按需为页面定义结构     | [集合和模板](/zh-CN/sdk/composition/)                          |
| 向读者展示经过筛选或组合的内容   | 视图（View）                                                   |

连接对象负责集中设置，由适配器读取输入时使用。`.source.ts`、`.collection.ts` 和 `.view.ts` 文件可以放在相关内容旁。来源属于其他包时，参阅[外部扩展](/zh-CN/sdk/extensions/)。

## 捕获远程和数据库输入 [#capture-remote-and-database-inputs]

| 输入                           | 用法                                                                                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 本地 Markdown、MDX 或文档 JSON | 使用 `@docs-sdk-dev/core/authoring` 的 `files(pattern, { exclude })`。                                                                                      |
| HTTP JSON                      | 声明具名捕获，运行 `docs sources sync NAME` 并保存锁定记录。参阅 [HTTP 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/http-source)。          |
| Git 或 GitHub 仓库             | 从 `@docs-sdk-dev/node/git-source` 使用 `pinGitSource`、`restoreGitSource` 和 `openGitSource` 固定到一个提交。                                              |
| 数据库                         | 通过确定性查询，将所需数据导出到经过验证的快照。参阅 [SQLite 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/database)。                       |
| Notion、Contentful 和 Sanity   | 从 `@docs-sdk-dev/core/sources` 用 `notionDocs`、`notionBlocks`、`contentfulEntries` 或 `sanityDocuments` 读取捕获的 JSON，按导出数据形状选择适配器。       |
| GitHub Releases                | 用 `githubReleases({ file })` 读取捕获的发布 JSON。                                                                                                         |
| Agent Skills                   | 用 `@docs-sdk-dev/core/presets` 中的 `skillDocs()` 发布本地或固定 Git 提交中的 `SKILL.md`。[Agent Skills 指南](/site/skills/)                               |
| 表格数据、schema 和注册表      | 用 `dataRecords` 读取捕获的 JSON 或 CSV，`configuration` 读取 JSON Schema 字段，`registry` 读取 Docs SDK 注册表目录。[配置参考](#configuration-environment) |
| Storybook 与设计令牌           | 通过 `storybook` 或 `storybookCatalog` 读取索引条目，用 `designTokens` 或 `designTokenCatalog` 读取捕获的令牌定义。                                         |
| 声明文件与 OpenAPI             | 将实际随版本分发的输入交给 [TypeScript 和 OpenAPI Source](/zh-CN/framework/generation/)。                                                                   |

保留锁定记录或输入修订版，使其他检出也能复现编译。需要身份验证的请求在同步过程中发出。构建读取已验证的快照，并执行来源授权。Reader 读取已发布的数据及其出处。

## 从固定的 Git 目录重新构建 [#rebuild-git-source]

在 `docs.sources.json` 中为来源声明名称、`repository`、`ref` 和文档所在的 `directory`。运行 `docs sources sync handbook` 解析引用、写入锁文件，再提交锁文件。新构建机有仓库访问权限时，运行 `docs sources restore handbook`，再按恢复的字节构建。即使分支已向前移动，恢复仍会使用锁定的提交。

如果成品文档已在项目快照中，直接用 `files()`。如果输入是抓取的 GitHub Releases JSON，且发布内容要跟随发布记录，使用 `githubReleases({ file })`。验证 Git 锁时，推进上游引用，确认恢复后的文档和资源仍与第一次构建一致，再进行新一轮同步。

## 发布抓取的 CMS 指南 [#publish-cms-guide]

根据响应格式选择适配器。`notionDocs` 根据一个父级的直接内容块生成文档。`sanityDocuments` 读取 GROQ 返回的记录。`contentfulEntries` 读取某个语言下完整的 entries 响应。适配器保留上游标识和输入修订。发布事实包含选中的来源记录，请只选需要发行的字段。

[CMS 消费项目](https://github.com/LioRael/docs-sdk/tree/main/examples/cms)用 Collection 和 `cmsTemplate()` 接入适配器。复现单个来源时，在 `docs.sources.json` 配置捕获任务，运行 `docs sources sync <name>` 和 `docs build`。本地 JSON 也可以作为适配器的 `file`。从独立 Reader 验证一篇文章的可移植内容及其来源事实。不支持的内容块、富引用或嵌套对象需要项目提供投影。

## 从目录生成参考页 [#publish-catalog-reference]

[Storybook 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/storybook)将抓取的 Storybook 索引组织成参考页。注册 `storybookCatalog({ scope, index, url }).source`，再在 `collections` 调用该目录的 `reference(entryIds)` 选择条目。未选条目仍会保留为事实。每个已选页面都链接到 Storybook 并记录输入修订。抓取文件提供元数据，配置的 URL 仍需能提供 Storybook 预览。

若只处理一个文件，注册 `designTokenCatalog({ scope, source, title })` 返回的 `source`，再把它的 `reference()` 加到 `collections`。如果模板需要为每个令牌读取一条记录，使用 `designTokens({ source })`。

## 发布配置和环境变量参考 [#configuration-environment]

`@docs-sdk-dev/core/presets` 中的 `configurationDocs()` 和 `environmentDocs()` 各自发布一个参考页：

```ts
import { configurationDocs, environmentDocs } from "@docs-sdk-dev/core/presets"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  extensions: [
    configurationDocs({ source: "content/app.schema.json" }),
    environmentDocs({ source: ".env.example" }),
  ],
})
```

`/configuration/` 列出 JSON Schema 的每个属性，嵌套属性使用 `tls.cert` 这样的点分名称，并列出类型、是否必填、默认值、描述、可选值和约束。本地 `$ref` 会被解析。`/environment/` 列出示例文件中的每个变量，变量值作为示例显示，紧邻其上方的注释行作为描述。只有来源声明了某项信息时才显示对应列，因此示例文件不会显示类型、默认值或必填状态。如需说明这些信息，请为 `environmentDocs()` 传入 JSON Schema。

`environmentDocs()` 只接受 `.env.example`、`.env.sample`、`.env.template`、`.env.defaults` 或 JSON 文件；遇到真实的 `.env` 文件会以 `DOCS_SOURCE_INVALID` 停止构建。它从不读取进程环境变量。两个页面都会在大纲旁以 `source` [展示项](/site/presentation/)显示来源文件及其修订。可以修改 `scope`、`title` 和 `description`，或传入继承 `referenceTemplate()` 的 `template`。`configuration()` Source 仍会把每个属性发布为可查询的语义事实。

## 发布设计系统文档 [#design-system]

从[令牌示例](https://github.com/LioRael/docs-sdk/tree/main/examples/tokens)开始，或在项目中添加以下文件。`link` 引用了 `accent` 的颜色。修改主色并重新构建，确认两处色样一起更新。

```json title="content/sources/site.tokens.json"
{
  "accent": { "$type": "color", "$value": "#4e44a8" },
  "link": { "$value": "{accent}" },
  "gap": { "$type": "dimension", "$value": { "value": 8, "unit": "px" } }
}
```

在 `docs.config.ts` 中添加集合。

```ts
import { designSystemDocs } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  collections: [designSystemDocs()],
})
```

运行 `docs build`，打开 `/tokens/reference/`。页面按类型展示样例，列出来源文件并提供 JSON 下载。CSS 文件只包含支持转换的自定义属性，例如这里会生成 `--link: #4e44a8`。在 JSON 中查看原始表达式和来源，或运行 `docs entity token:tokens/link` 检查依赖。字体样例使用读者设备上已安装的字体。

- **选择文件。** 默认匹配项目快照中的 `**/*.tokens.json` 和 `**/tokens.json`。通过 `include` 和 `exclude` 传入匹配模式数组，缩小范围。用不同的 `scope` 区分独立的令牌集。别名可以引用同一集合内其他文件的令牌。遇到 `DOCS_TOKEN_SOURCE`，检查报错文件中是否有重复路径、缺失的目标或循环引用。用 `"$extends": "{base}"` 继承分组。通过本地 JSON Pointer 可读取局部值，例如 `{"$ref":"#/gap/$value/value","$type":"number"}` 会读取上例中间距的数值。外部引用会报错。
- **接入其他来源。** 设置 `include: ["**/*.tokens.css", "**/*.tokens.ts", "**/*.tokens.js"]` 可显式读入这些文件。CSS 文件可以有多个静态规则块，变量名必须唯一，例如 `:root { --radius: 8px; --small: var(--radius); }`。本地可信模块默认导出令牌树，例如 `export default { brand: { $type: "color", $value: "#334455" } }`。构建会执行模块，请勿匹配不受信任的文件。其他格式可用 `adapter({ source, text })` 返回同样的令牌树。返回 `undefined` 会继续使用内置读取器。[StyleX 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/tokens) 直接读取传给 `stylex.defineVars` 的 JSON 颜色表。请分文件导出条件样式。CSS 读取器处理根变量，媒体查询和层叠规则由样式工具链处理。
- **发布变体。** 把两份 `site.tokens.json` 分别放在 `content/sources/@scheme=light/` 和 `content/sources/@scheme=dark/`。在 `dimensions` 中将 `scheme` 声明为版本维度，取值为 `light` 和 `dark`。共享间距可以放在 `content/sources/layout.tokens.json`。每个版本都有独立的事实、样例和下载文件。
- **调整页面。** 把已注册的示例 ID 传给 `preview`，展示令牌在实际界面中的效果。用 `templateConfig` 调整 `preview`、`values`、`sources` 和 `exports` 的顺序。要改变布局，可以用 `extendTemplate` 扩展 `designSystemTemplate`，或传入读取 `DesignSystemData` 的自定义 `template`。

## 编写来源适配器 [#write-a-source-adapter]

枚举与提取分开时，使用 `defineSource({ discover, extract })`。发现结果应包含稳定 ID 和源路径。通过 `context.read` 提取记录，以追踪输入修订版。适配器需要可复用且需验证的选项时，为选项提供 Standard Schema，并实现 `load(options, context)` 或可配置的 `discover`、`extract`。需要校验适配器输出时，同时提供 `record` schema。

在多个 Collection 之间共享同一个 Source 实例即可复用提取结果。每次构建中，同一实例在相同的作用域、筛选条件和路由参数下只加载一次。

调用 `await context.readSource(other)` 组合 Source。它返回同一项目快照中另一个 Source 的完整输出：记录、事实、关系、资源和诊断。被读取的 Source 以自己的 `sourceId` 作为作用域；没有 ID 时使用调用方的作用域。传入 `{ scope }` 可指定其他作用域。读取 Source 不会发布它的输出。若它自己的事实或页面也要出现，请将它登记到 `sources` 或 Collection。

读取方会继承所读内容的约束。它的记录、事实和资源会带上上游记录、事实、资源及受保护 Collection 的访问规则。它的收据包含上游的输入读取，`docs sources inspect` 也会列出上游 Source。上游输出变化时，带缓存的读取方会重新运行。只有每个上游 Source 都以唯一的 `sourceId` 登记且返回可移植数据时，读取方才会被缓存。通过 `readSource` 直接或间接读取自身的 Source 会报告 `DOCS_SOURCE_CYCLE`。

每份输出中的记录键和事实 ID 必须唯一（`DOCS_SOURCE_CONFLICT`），资源路径必须是唯一的相对路径（`DOCS_SOURCE_ASSET`）。严重级别为 `error` 的诊断会在其位置终止构建。Source 声明了 `inputs` 时，读取其他路径会报告 `DOCS_SOURCE_INPUT`。字节读取应留在适配器中，不要把凭据写入记录数据、页面源码或输出元数据。Source 返回其读取到的凭据时会报告 `DOCS_SOURCE_SECRET`。

适配器可用 `acceptsSelection: true` 启用标量谓词下推。宿主提供 `context.selection` 后，适配器执行条件，并将实际执行的同一条件作为 `appliedWhere` 返回。收据会记录已执行的阶段。需要先解析版本或访问权限的视图，由宿主保留完整候选，再筛选和分页。

## 检查构建和缓存行为 [#inspect-build-and-cache-behavior]

用 `docs sources inspect` 查看输入路径、修订版、上游 Source 和产物修订版。使用 `inputs: "context"` 缓存策略的适配器，承诺只按追踪的读取和选项产生可复现的记录。提取逻辑改变时，用适配器版本使缓存失效。对耗时工作传递 `signal`，由任务主动配合取消。捕获失败时，先检查诊断和当前锁定记录再重试。候选构建失败后，上一次成功发布仍可用。

已安装声明的提取器可使用宿主提供的 `memoizeDeclarations`。缓存键应包含提取器实现和选项，结果应是可移植数据。声明文件与包清单都通过回调提供的 reader 读取。宿主跨构建复核已命中和未命中的路径探测。项目数据继续通过常规 Source 输入读取。

## 生成 Blood API 参考页 [#blood-reference]

安装 `@docs-sdk-dev/blood` 后，在文档项目中运行 `npx docs-blood --cwd ../library --out content/api/blood.json`。要采集本机 Blood 标准库，将 `--cwd ../library` 换成 `--stdlib`。在 `docs.config.ts` 中注册集合。

```ts
import { bloodReference } from "@docs-sdk-dev/blood"

export default {
  collections: [bloodReference({ id: "library", scope: "api", input: "content/api/blood.json" })],
}
```

运行 `npx docs build` 后，`/api/` 下会为每个命名空间生成一页。提交 JSON 后，构建环境无需安装 Blood 编译器。如果快照中包含其他工作区成员，请从工作区根目录重新采集，并加上 `--directory pkg/library`。详见 [Blood 参考](/zh-CN/reference/api/blood/)和[编译器采集](/zh-CN/reference/api/blood-capture/)。

## 发布 GraphQL 和 AsyncAPI 参考文档 [#schema-sources]

以下 schema 入口自 0.4.0 起可用。使用前请核对已安装软件包的公开入口。[软件包兼容性](/zh-CN/reference/compatibility/)

文档需要引用类型或事件契约时，使用 schema Source。将 schema 文件放进项目，并把 Source 加入 `docs.config.ts` 的 `collections`。安装 `@docs-sdk-dev/openapi`。使用 GraphQL 入口时，还要安装可选的 `graphql` peer 依赖。

```ts title="docs.config.ts"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { asyncapi, schemaReferenceTemplate } from "@docs-sdk-dev/openapi/asyncapi"
import { graphql } from "@docs-sdk-dev/openapi/graphql"

export default {
  collections: [
    defineCollection({
      id: "events",
      from: asyncapi("api/streetlights.yaml"),
      template: schemaReferenceTemplate(),
    }),
    defineCollection({ id: "store", from: graphql("api/store.graphql") }),
  ],
}
```

这个配置为 AsyncAPI 3 规范、频道和操作生成参考页面。发送与接收操作关联同一个捕获文件中的频道。GraphQL Collection 只发布事实，不生成文章路由。它验证本地 schema SDL，合并类型扩展，并保留签名、命名类型引用和声明位置。两个 Source 均读取静态输入。频道引用损坏或 SDL 无效时，分别报告带源位置的 `DOCS_ASYNCAPI_SCHEMA` 或 `DOCS_GRAPHQL_SCHEMA`。
