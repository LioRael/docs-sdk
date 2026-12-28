---
description: "查找已安装的命令，核对操作的 schema，并选择适合的验证方式。"
---

# Docs SDK CLI 参考

本参考描述用于构建本手册的 CLI。在项目中运行 `docs --help`，可查看实际可用的命令。

从项目目录执行已安装的 `docs`。脚手架生成的项目脚本会用该项目的依赖运行它。用 `--root <directory>` 可以指向另一个项目。

| 目标                                    | 命令                                           |
| --------------------------------------- | ---------------------------------------------- |
| 构建并观察本地文件                      | `docs dev`                                     |
| [在 Studio 中编辑](/zh-CN/site/studio/) | `docs studio`                                  |
| [复核代码变化](/zh-CN/agent/autopilot/) | `docs autopilot run --since HEAD^`             |
| 编译输入并验证链接                      | `docs validate`                                |
| 检查语义契约                            | `docs check`                                   |
| 发布本地修订版                          | `docs build`                                   |
| 构建并运行 Site SSR 服务器              | 先执行 `docs build --ssr`，再执行 `docs start` |
| 验证当前修订版                          | `docs verify`                                  |
| 查询已发布内容                          | `docs context "your question"`                 |
| 说明编辑的下游影响                      | `docs impact`                                  |
| 复核迁移候选方案                        | `docs migrate fumadocs content/docs --preview` |

[查看完整命令目录](/zh-CN/reference/cli/commands/)。目录以已安装 CLI 的注册表为准，包括辅助命令及其参数形式。

## 与其他工具集成 [#integrate-with-another-tool]

`docs guide` 提供简明 Agent 工作流程，`docs guide --advanced` 提供完整目录。`docs operations` 列出输入和输出的 schema。`docs op <id> '<json>'` 执行操作并返回结构化结果。例如，可在项目根目录执行 `docs op docs.validate '{}'`。

`docs mcp` 通过 stdio 提供默认工具。高级目录需要 `--advanced`，写操作还需要显式写权限。只有任务涉及源文件修改时，才应让客户端使用写操作。

通过本地操作应用块、Fragment、导航或 MDX 预览时，传入预览返回的 `review` 和 `candidateRevision`，并把 `snapshot` 作为 `expectedSnapshot`。MDX 还要把已检查的 `revision` 作为 `expectedRevision` 传入。如果源文件已经包含复核过的字节，重复应用会返回 `already_current`。

### 配置 stdio MCP 客户端 [#configure-a-stdio-mcp-client]

将客户端命令设为已安装可执行文件的**绝对路径**。支持 `mcpServers` 配置的客户端可按下例注册本地手册。请将两处路径都换成实际安装和项目目录。

```json
{
  "mcpServers": {
    "handbook": {
      "command": "/work/handbook/node_modules/.bin/docs",
      "args": ["mcp", "--root", "/work/handbook"]
    }
  }
}
```

重启客户端并列出工具。通过 Context 查询已构建页面中的一句话，再运行 Check 检查项目。本地服务器可以加载受信任配置。对已部署的发布物，可启动 `docs mcp --remote https://docs.example.org/handbook/ --pin <inventory-sha256>`，对保留的修订版提供只读查询。固定的摘要应对应实际想读取的发布版本。

### 查询远程发布物 [#query-a-remote-publication]

远程服务器用产物清单验证字节，可固定到确切发布物，而无需加载项目代码。`docs_read` 读取文档、章节和标题。存在搜索索引时提供 `docs_search` 和 `docs_context`，存在语义索引时提供 `semantic_entity` 和 `semantic_trace`。只需要首条摘录时，向 `docs_context` 传入 `limit: 1`，或运行 `docs context "你的问题" --limit 1`。默认最多返回三条。

要读取完整章节或标题下的原文，向 `docs_read` 传入 `{ citation: results[0].citation }`，其中引用取自 `docs_context` 或 `docs_search` 的返回值。保留引用中的版本、路由和修订信息。构建或产物清单发生变化时，读取会失败。重新查询即可获取新发布物的引用。本地服务器需要启用 `--advanced` 才能使用 `docs_read`。

已捕获示例的检查及回执见[生成并验证示例资源](/zh-CN/sdk/resource-generation/)。

## 自动化派生内容复核 [#automate-derivation-review]

用 `docs op docs.derivations '{"context":{"locale":"zh-CN"},"status":"stale"}'` 获取带状态的记录、源快照和诊断。项目较大时，可从 `docs derivations-page '{"context":{"locale":"zh-CN"},"limit":25}'` 开始分页。继续查询时保持相同的筛选条件，将返回的 `snapshotRevision` 作为 `expectedSnapshot`，`nextCursor` 作为 `cursor`。快照发生变化时，重新开始查询。

操作注册表提供 `docs.derivations`、`docs.derivations.page`、`docs.derivations.plan`、`docs.derivations.confirm` 和 `docs.derivations.migrate`。报告、计划和迁移导出为只读操作。确认会更新确认文件，需要写权限。应用计划前请参照[版本复核流程](/zh-CN/site/editions/)。

在 Node 中，从 `@docs-sdk-dev/node` 导入 `reportDerivations`、`planDerivationConfirmation` 和 `confirmDerivations`，均需传入文档项目根目录。完成复核后，将计划的 `review` 令牌传给确认方法。编译器集成可以把已编译的文档和语义索引交给 `@docs-sdk-dev/core` 的 `analyzeDerivations`。发布物消费者可以通过 [Reader](/zh-CN/sdk/reader/) 查询 `derivesFrom` 关系。

```ts
import { reportDerivations } from "@docs-sdk-dev/node"

const review = await reportDerivations(process.cwd(), {
  context: { locale: "zh-CN" },
  status: "stale",
})
for (const { source, target } of review.rows) {
  console.log(source.file ?? source.variantId, target.file ?? target.variantId)
}
```

## 可执行入口 [#executable-entry-points]

主要可执行命令是 `docs`，由 `@docs-sdk-dev/cli` 安装。`docs-site` 会通过 `@docs-sdk-dev/cli/command` 调用当前项目解析到的同一个 CLI。可通过该子路径转发命令。应用需要调用编译操作时，应使用带类型的 CLI 包入口。

独立的 `create-docs-sdk` 用来生成入门项目。传入目标目录，可用 `--framework react|next` 生成独立宿主。`--renderer solid|react` 在 create-docs-sdk 0.5.0 及以上版本中选择 Site 渲染框架。已有的 `--framework solid` 选项也会生成默认的 Solid Site。在生成的目录中安装依赖，再运行其开发脚本。各版本支持的宿主见[安装指南](/zh-CN/get-started/installation/)。

`@docs-sdk-dev/blood` 提供独立命令 `docs-blood`，用于采集 Blood 项目或标准库。运行 `docs-blood --help` 查看筛选和版本选项，再[用采集的 JSON 生成参考页](/zh-CN/sdk/sources/#blood-reference)。

## 分发器选项 [#dispatcher-options]

`docs --help` 列出主要命令，`docs <command> --help` 列出相应的参数形式，两者都接受 `-h`。分发器会在调用操作前处理这些选项。

| 选项或形式                                                  | 作用                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `--root <dir>`                                              | 从该目录解析项目输入。默认为当前工作目录。                                              |
| `--json`                                                    | 对支持格式化输出的命令返回 JSON。                                                       |
| `--format json` 或 `--format text`                          | 显式指定输出格式。默认向终端输出文本，向管道输出 JSON。                                 |
| `--no-project-code`                                         | 限制操作分发和本地 MCP 执行项目代码。开发构建需要执行项目代码。                         |
| `docs read --format markdown`                               | 只输出选中页面、小节或标题的正文。找不到内容时返回非零退出码。需要修订号时用 `--json`。 |
| `docs context --gap-report`                                 | 用与 Context 相同的查询或验证输入，输出它发现的文档缺口 JSON 报告。                     |
| `docs typegen [publication-dir [--pin <inventory-sha256>]]` | 从现有发布物生成声明。默认读取 `dist/site`，可用固定摘要核对产物清单修订版。            |

```sh
docs context "How do I deploy a translated site?" --gap-report
docs typegen dist/site > docs.generated.d.ts
```

用 `docs typegen --project` 从当前项目源文件生成类型。结果是编辑器可用的 TypeScript。从已发布产物生成时，机器只需有发布文件和 CLI。

[Docs SDK CLI](https://www.npmjs.com/package/@docs-sdk-dev/cli) 以 `@docs-sdk-dev/cli` 发布到 npm，并提供 `docs` 命令。
