---
template: agent-task
data: { product: framework }
description: "在应用自己的路由中渲染文档。先在页首选择框架，再选择项目类型。"
---

# Framework Agent 快速入门

把真实的帮助文章和应用负责的目标路由交给 Agent。提示词会要求它用所选适配器渲染，并验证一个标题链接和一个原生控件。

:::when{framework="solid"}
添加适配器前，先检查 [SolidJS 编译器配置](/zh-CN/framework/vite/)。
:::

:::when{integration="next"}
用服务端组件渲染正文，用客户端组件提供交互控件。
:::

:::when{project="existing"}
在已有项目中，先向 Agent 指明现有的工作区、包管理器和构建命令。
:::
