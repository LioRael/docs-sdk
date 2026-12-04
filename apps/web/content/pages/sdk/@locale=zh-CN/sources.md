---
description: "接入捕获的输入、发现来源记录，并将来源与编译提供方组合。"
---

# 连接输入并发现记录

先确定生产端要读取什么。目录中已有完整页面时，使用文件发现和来源视图。输入是结构化数据时，用来源提取记录。需要在编译钩子中输出事实、关系、诊断或资源时，使用提供方。

| 职责                             | 资源                                                           |
| -------------------------------- | -------------------------------------------------------------- |
| 描述输入的位置或特定外部连接     | 连接，例如就近放置的 `.connection.ts` 或可追踪的 HTTP 来源声明 |
| 枚举项目捕获中符合条件的资源     | 文件发现或适配器的 `discover` 函数                             |
| 提取有类型的数据并记录出处       | 来源（Source）                                                 |
| 生成编译事实、关系、发现项或资源 | 提供方（Provider）                                             |
| 选择记录，按需为页面定义结构     | [集合和模板](/zh-CN/sdk/composition/)                          |
| 向读者展示经过筛选或组合的内容   | 视图（View）                                                   |

连接对象负责集中设置，由适配器读取输入时使用。`.source.ts`、`.collection.ts` 和 `.view.ts` 文件可以放在相关内容旁。来源属于其他包时，参阅[外部扩展](/zh-CN/sdk/extensions/)。

## 捕获远程和数据库输入 [#capture-remote-and-database-inputs]

| 输入                           | 用法                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 本地 Markdown、MDX 或文档 JSON | 使用 `@docs-sdk-dev/core/authoring` 的 `files(pattern, { exclude })`。                                                                                |
| HTTP JSON                      | 声明具名捕获，运行 `docs sources sync NAME` 并保存锁定记录。参阅 [HTTP 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/http-source)。    |
| Git 或 GitHub 仓库             | 从 `@docs-sdk-dev/cli/git-source` 使用 `pinGitSource`、`restoreGitSource` 和 `openGitSource` 固定到一个提交。                                         |
| 数据库                         | 通过确定性查询，将所需数据导出到经过验证的快照。参阅 [SQLite 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/database)。                 |
| Notion、Contentful 和 Sanity   | 从 `@docs-sdk-dev/core/sources` 用 `notionDocs`、`notionBlocks`、`contentfulEntries` 或 `sanityDocuments` 读取捕获的 JSON，按导出数据形状选择适配器。 |
| GitHub Releases                | 用 `githubReleases({ file })` 读取捕获的发布 JSON。                                                                                                   |
| 表格数据、schema 和注册表      | 用 `dataRecords` 读取捕获的 JSON 或 CSV，`configuration` 读取 JSON Schema 字段，`registry` 读取 Docs SDK 注册表目录。                                 |
| Storybook 与设计令牌           | 通过 `storybook` 或 `storybookCatalog` 读取索引条目，用 `designTokens` 或 `designTokenCatalog` 读取捕获的令牌定义。                                   |
| 声明文件与 OpenAPI             | 将实际随版本分发的输入交给 [TypeScript 和 OpenAPI 提供方](/zh-CN/framework/generation/)。                                                             |

保留锁定记录或输入修订版，使其他检出也能复现编译。需要身份验证的请求在同步过程中发出。构建读取已验证的快照，并执行来源授权。Reader 读取已发布的数据及其出处。

## 编写来源适配器 [#write-a-source-adapter]

枚举与提取分开时，使用 `defineSource({ discover, extract })`。发现结果应包含稳定 ID 和源路径。通过 `context.read` 提取记录，以追踪输入修订版。适配器需要可复用且需验证的选项时，为选项提供 Standard Schema，并实现 `load(options, context)` 或可配置的 `discover`、`extract`。需要校验适配器输出时，同时提供 `record` schema。

在集合之间共享同一来源实例可以复用提取结果。来源可以通过 `context.readProvider(id)` 关联已注册提供方的事实。由适配器负责字节读取，记录、页面源文件和输出元数据里应避免包含凭据。

## 检查构建和缓存行为 [#inspect-build-and-cache-behavior]

用 `docs sources inspect` 查看输入路径、修订版和提供方回执。使用 `inputs: "context"` 缓存策略的适配器，承诺只按追踪的读取和选项产生可复现的记录。提取逻辑改变时，用适配器版本使缓存失效。对耗时工作传递 `signal`，由任务主动配合取消。捕获失败时，先检查诊断和当前锁定记录再重试。候选构建失败后，上一次成功发布仍可用。

## 发布 GraphQL 和 AsyncAPI 参考文档 [#schema-sources]

以下 schema 入口可在工作区发行中使用。使用前请核对已安装软件包的公开入口。[软件包兼容性](/zh-CN/reference/compatibility/)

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
