---
theme: landing-transition
template: agent-task
description: "为编码 Agent 选择一项任务，或按步骤手动安装。"
---

# 快速开始

选择任务和项目类型后，可以分享当前网址，或打开对应的 Markdown，把任务交给编码 Agent。

:::when{goal="site-static site-ssr"}
Docs Site 默认使用 Solid 2 的 Start 模式。要使用 React，参见[安装指南](/zh-CN/get-started/installation/)。任务会安装 [product-docs](/zh-CN/agent/skills/)，编写并验证一篇指南。
:::

:::when{goal="framework"}
如果应用负责路由，请使用 [Framework 宿主](/zh-CN/framework/hosts/)。下方任务使用 SolidJS。
:::

:::when{goal="sdk-read sdk-publish"}
通过 [SDK](/zh-CN/sdk/overview/)，可以在程序中读取或生成文档包，无需搭建站点。
:::

:::when{project="existing"}
在已有项目中，先向 Agent 指明现有的工作区、包管理器和构建命令。
:::

为产品编写文档时，优先使用已安装的 [`product-docs`](/zh-CN/agent/skills/)。选择“已有项目”可复用现有工具，保留项目指引。
