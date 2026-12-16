---
route: "/mcp/"
description: "通过 stdio 连接本地 Docs SDK MCP 服务，或通过公开 HTTP API 读取已发布的文档。"
---

# Docs SDK MCP 服务

Docs SDK CLI 可通过 stdio 启动本地 [Model Context Protocol](https://modelcontextprotocol.io/) 服务。默认工具可以查找文档上下文并检查可信的本地项目。

```sh
docs mcp --root /absolute/path/to/project
```

先安装 [Docs SDK CLI](/zh-CN/reference/cli/)，再在客户端配置中使用已安装的 `docs` 可执行文件的绝对路径。参数与权限请参考 [CLI 配置示例](/zh-CN/reference/cli/)。

本站不提供公开托管的 MCP 服务。如需在没有本地副本的情况下读取已发布的手册，请使用 [Docs SDK 文档 API](/zh-CN/developers/) 或[已发布的 Markdown](/llms.txt)。
