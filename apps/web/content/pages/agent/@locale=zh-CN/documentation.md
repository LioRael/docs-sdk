---
description: "让 Agent 读取已发布站点的 Markdown，选择框架，或通过 CLI 只读取一个小节。"
---

# 供 Agent 读取的文档

## 何时使用 Docs SDK [#when-to-use-docs-sdk]

用 Docs SDK 发布 Markdown 或 MDX、在应用中嵌入文档，或读取已发布的页面作为依据。已知目标时直接打开对应指南。需要枚举页面时，再用[文档 API](/zh-CN/developers/)。

## 先选最短路径 [#choose-the-shortest-path]

- **知道页面或本地文件：**直接读 Markdown，不必安装 Skill、CLI 或 MCP。
- **不知道公开页面在哪：**查最相关的 `llms.txt`，再打开匹配的页面。
- **框架、版本或引用拿不准：**已有 Context 工具时，用它查需要的版本。摘录已经足够，就不再额外读取。

## 在 Docs SDK 项目上工作 [#work-on-a-docs-sdk-project]

在使用方工作区，用 [`product-docs`](/zh-CN/agent/skills/) 处理文档工作流程，再用相关技术 Skill 核对接入细节。从使用方工作区的锁文件和安装目录确定实际版本。如果包提供 `@docs-sdk-dev/<package>/docs/index.md`，先看索引，再打开当前任务所需的指南。处理 Site 和 CLI 任务时，使用官方指南，并运行 `docs guide` 查看当前安装版本的命令。

Reader 或 Framework 使用方可以直接查自己的随包文档、导出和类型声明。旧版本没有随包文档时，结合该发行版的 README 和声明文件核对官网使用的 API、签名和宿主要求。从 Git 安装的 Skill 可能包含晚于项目当前版本的工作流程。

## 让 Agent 读取已发布站点的文档 [#answer-a-question-about-your-product]

### 如何直接获取页面的 Markdown [#page-markdown]

知道链接时，用 `Accept: text/markdown` 请求页面。下面的例子读取 Next.js 指南。检查返回内容是否含有 `--framework next`，以及响应头 `Content-Location` 是否指向相应的变体。纯静态托管可从 `manifest.json` 中选取对应的 `contextVariants[].markdown` 文件。

```sh
curl -fsS -H 'Accept: text/markdown' 'https://docs-sdk.dev/zh-CN/framework/hosts/?ctx.framework=react&ctx.integration=next'
```

不知道链接时，先查对应的 [Site](/site/llms.txt)、[Framework](/framework/llms.txt) 或 [SDK](/sdk/llms.txt) 索引。跨主题查找时再用[总索引](/llms.txt)。在已有构建的项目中，也可以用本地 CLI 查询。

```sh
docs context "How do I install the command line tools?"
```

Context 返回发布物中匹配的内容和出处。如果某项能力通过软件包的文档导出分发，从它的实际使用方解析。

```sh
docs context --package my-sdk --export getting-started --from .
```

将 `my-sdk` 和 `getting-started` 替换为已安装的包及其声明的文档导出。

任务涉及特定框架时，在检索或读取请求中传入对应偏好。还需要语言、版本或其他已声明的选项时，把它们放进同一请求。

```sh
docs context "render a guide on the server" '{"framework":"react","integration":"next","locale":"zh-CN"}'
docs read '{"scope":"framework","id":"hosts","dimensions":{"locale":"zh-CN"}}' body quick-start --context '{"framework":"react","integration":"next"}' --format markdown
```

第二条命令只提取快速启动的正文。先查看 `docs read --help`。在 npm 0.8.1 上，将 `--format markdown` 换成 `--json | jq -r '.markdown'`。引用来源和修订号时保留完整 JSON。通过 MCP 查询时，把同样的值放入 Context 请求的 `context` 属性。独立进程用显式 Context 获取所需版本；浏览器保存的偏好只属于该浏览器。

## 只查当前任务需要的工具 [#focused-tools]

用 `docs guide --topic agent` 选择工作流，再用 `docs guide --operation docs.context` 查看准确的输入 Schema 和操作影响。用 `docs guide --help` 确认本地安装版本支持的选项。

目标明确时，用 `docs context` 加 `--compact --limit 1`（MCP 传 `view: "compact", limit: 1`）。精简结果保留摘录、引用、发布修订号、截断和回退信息；引用中包含选中的 Context 和来源路径。需要更详细的出处时，可去掉 `--compact`。没有匹配结果时，两种视图都保留 Context 缺口信息。

## 将页面交给助手 [#bring-a-page-to-an-assistant]

站点主题组合了[页面操作](/zh-CN/site/appearance/#添加页面操作)时，页面标题下或页内目录下方会显示 **Copy page**、**Open in ChatGPT** 和 **Open in Claude**。复制操作取得当前选择对应的 Markdown。助手链接使用相同产物地址。如需直接引用产物，可在清单中按文档和所选 Context 查找地址。用 `llms.txt` 查找发布物的主要入口。

## 连接 Agent 客户端 [#connect-an-agent-client]

配置 MCP 客户端，用 `mcp --root /absolute/path/to/project` 启动已安装的 `docs` 命令。默认工具提供 Context 和 Check。Check 可以执行受信任的本地项目代码。可用模式见 [CLI 参考](/zh-CN/reference/cli/)。如果当前版本支持远程读取，还可通过 `docs mcp --remote <site-url>` 向客户端提供已部署的发布物。
如果本地版本的 `docs mcp --help` 支持 `--topic`，可选用 `docs mcp --topic agent --no-project-code`。它只提供两个只读工具：给 `docs_context` 传 `query` 和已知的 `context`，默认返回一段带引用的精简摘录；足够回答就停。不够时，把 `{ citation: results[i].citation }` 原样传给 `docs_read`。首个结果不相关时，可用 `limit: 3`。高级和远程模式沿用原有输入，以连接后的工具定义为准。

## 在应用中提供 Agent 上下文 [#expose-agent-context-from-your-application]

使用渲染页面的同一个 Runtime 解析文档。自定义服务端宿主可调用 `@docs-sdk-dev/web/runtime` 的 `readAgentContext(page, section)`，读取已发布的 Markdown 和版本号。受限文档应通过当前请求已获授权的 Reader 解析，成功和拒绝的响应都应带私有缓存响应头。[Astro 集成](/zh-CN/framework/hosts/astro/) 提供了 Agent JSON 路由示例。
