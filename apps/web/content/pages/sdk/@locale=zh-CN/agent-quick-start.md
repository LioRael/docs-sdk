---
template: agent-task
data: { product: sdk }
description: "选择读取或生成文档发布物。两项任务都从自己的程序运行。"
---

# SDK Agent 快速入门

:::when{sdk-goal="sdk-read"}
如果要让 Agent 读取已安装依赖的安装章节，请提供包的文档导出或发布物的产物清单修订版，以及要读取的文档和章节。
:::

:::when{sdk-goal="sdk-publish"}
向 Agent 提供一个 Markdown 文件和稳定的文档 ID，要求它用 Reader 打开生成的发布物。
:::

:::when{project="existing"}
在已有项目中，先向 Agent 指明现有的工作区、包管理器和构建命令。
:::
