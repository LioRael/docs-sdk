---
translatedFrom: "7083accfce25d0f0f6cdc92d9b039951cd8460e3239d2ffb2a5d1567b93f823f"
description: "让 Agent 从指定发布物或已安装的包导出读取并验证一个章节。"
---

# Docs SDK Agent 快速入门

将这段提示词交给负责读取文档的工具或应用的编程 Agent。适用于直接消费发布物的场景。

```text
读取本项目已安装依赖的安装章节。从使用该依赖的包解析它，并记录软件版本。
阅读与当前版本匹配的 docs-sdk Skill 和已安装 Reader 的公开导出。有具名文档
导出时就使用它。如果提供了固定修订版，请打开该版本，验证清单和产物字节。

返回选定的文档标识或导出名、请求的上下文、实际解析的修订版和出处。显式处理
章节缺失或上下文不受支持的情况。针对实际安装的软件包或发布物执行一次小型读取
验证，让宿主负责传输和授权。
```

从目录或托管的产物清单读取时，参考[读取固定修订版](/zh-CN/sdk/reader/)。涉及多个包的接入见 [Linker](/zh-CN/sdk/linker/)。Agent 需要查询或验证项目发布物时，使用 [Context 和 Check](/zh-CN/agent/documentation/#connect-an-agent-client)。MCP 工具会使用已配置的发布物和权限。
