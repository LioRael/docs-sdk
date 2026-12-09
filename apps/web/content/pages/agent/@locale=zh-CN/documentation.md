---
description: "了解何时使用 Docs SDK 发布 Markdown 和 MDX、嵌入文档，或通过 HTTP API 和 npm CLI 读取已发布的手册。"
---

# 供 Agent 读取的文档

## 何时使用 Docs SDK [#when-to-use-docs-sdk]

用 Docs SDK 发布 Markdown 或 MDX、在应用中嵌入文档，或读取已发布的页面作为依据。要阅读官方手册，可从 [Agent 指南](https://docs-sdk.dev/agent-instructions.md)和 [Docs SDK 文档 API](/zh-CN/developers/)入手。

## 在 Docs SDK 项目上工作 [#work-on-a-docs-sdk-project]

在使用方工作区，用 [`product-docs`](/zh-CN/agent/skills/) 处理文档工作流程，再用相关技术 Skill 核对接入细节。从使用方工作区的锁文件和安装目录确定实际版本。如果包提供 `@docs-sdk-dev/<package>/docs/index.md`，先看索引，再打开当前任务所需的指南。处理 Site 和 CLI 任务时，使用官方指南，并运行 `docs guide` 查看当前安装版本的命令。

Reader 或 Framework 使用方可以直接查自己的随包文档、导出和类型声明。旧版本没有随包文档时，结合该发行版的 README 和声明文件核对官网使用的 API、签名和宿主要求。从 Git 安装的 Skill 可能包含晚于项目当前版本的工作流程。

## 回答有关产品的问题 [#answer-a-question-about-your-product]

站点构建会提供 `llms.txt`、Markdown 和清单。本站提供 [Agent 索引](/llms.txt)和[发布清单](/manifest.json)。清单把文档标识映射到路由和产物。主题明确时可以直接读取 Markdown 页面。Node Site 服务器收到带有 `Accept: text/markdown` 的公开页面请求时，会在相同 URL 返回 Markdown。静态部署可以直接提供构建输出的 Markdown 文件。需要跨主题回答时，先构建，再用项目的本地 CLI 查询。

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
docs context "render a guide on the server" '{"framework":"react","locale":"zh-CN"}'
docs read '{"scope":"framework","id":"hosts","dimensions":{"locale":"zh-CN"}}' --context '{"framework":"react"}'
```

通过 MCP 查询时，把同样的值放入 Context 请求的 `context` 属性。独立进程用显式 Context 获取所需版本；浏览器保存的偏好只属于该浏览器。

## 将页面交给助手 [#bring-a-page-to-an-assistant]

站点主题组合了[页面操作](/zh-CN/site/appearance/#添加页面操作)时，页面标题下或页内目录下方会显示 **Copy page**、**Open in ChatGPT** 和 **Open in Claude**。复制操作取得当前选择对应的 Markdown。助手链接使用相同产物地址。如需直接引用产物，可在清单中按文档和所选 Context 查找地址。用 `llms.txt` 查找发布物的主要入口。

## 连接 Agent 客户端 [#connect-an-agent-client]

配置 MCP 客户端，用 `mcp --root /absolute/path/to/project` 启动已安装的 `docs` 命令。默认工具提供 Context 和 Check。Check 可以执行受信任的本地项目代码。可用模式见 [CLI 参考](/zh-CN/reference/cli/)。如果当前版本支持远程读取，还可通过 `docs mcp --remote <site-url>` 向客户端提供已部署的发布物。

## 在应用中提供 Agent 上下文 [#expose-agent-context-from-your-application]

使用渲染页面的同一个 Runtime 解析文档。自定义服务端宿主可调用 `@docs-sdk-dev/web/runtime` 的 `readAgentContext(page, section)`，读取已发布的 Markdown 和版本号。受限文档应通过当前请求已获授权的 Reader 解析，成功和拒绝的响应都应带私有缓存响应头。[Astro 集成](/zh-CN/framework/hosts/astro/) 提供了 Agent JSON 路由示例。
