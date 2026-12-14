---
description: "为编程 Agent 提供正确的项目、已安装的文档和可验证的目标。"
---

# 使用 Agent 构建文档

普通文案修改只需告诉 Agent 改哪篇 Markdown、改成什么。需要跨页复用或维护整套产品文档时，再用 [`product-docs`](/zh-CN/agent/skills/)。接入框架或读取某一节时，直接选择下表中的任务。如果是新项目，在[快速开始](/zh-CN/get-started/quick-start/)中选择起点，把任务复制给可以访问你的仓库的编程 Agent。如果已有站点，指出需要修改的页面或功能，并说明改动后读者可以做什么。

编程 Agent 负责修改源文件。若是读者针对已发布的产品提问，可以通过 [Markdown、Context 或 MCP](/zh-CN/agent/documentation/)读取发布物。

第一项任务应足够具体，可以一次验证。例如，让 Agent 把新用户第一天要运行的命令补进指南，构建站点，再给出生成的 URL。

| 任务                   | 可复制的 Agent 提示词                                                |
| ---------------------- | -------------------------------------------------------------------- |
| 发布或维护独立站点     | [Docs Site Agent 快速入门](/zh-CN/site/agent-quick-start/)           |
| 在原生应用中嵌入文章   | [Docs Framework Agent 快速入门](/zh-CN/framework/agent-quick-start/) |
| 解析和验证已发布的知识 | [Docs SDK Agent 快速入门](/zh-CN/sdk/agent-quick-start/)             |
