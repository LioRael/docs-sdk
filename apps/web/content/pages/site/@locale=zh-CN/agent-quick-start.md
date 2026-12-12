---
template: agent-task
data: { product: site }
description: "选择部署方式和项目类型，再将任务复制给可以访问站点项目的 Agent。"
---

# Site Agent 快速入门

例如，可以请 Agent 编写从每日备份恢复的指南，提供实际的恢复命令，并让它验证发布指南的 HTML 和 Markdown。

:::when{site-goal="site-ssr"}
按请求渲染时，请部署同一次构建生成的[服务器和静态文件](/zh-CN/site/deploy/#serve-the-site-at-request-time)。
:::

:::when{project="existing"}
在已有项目中，先向 Agent 指明现有的工作区、包管理器和构建命令。
:::
