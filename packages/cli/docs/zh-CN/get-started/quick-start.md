# 快速开始

如果要部署到静态托管平台，请选择 **Site（静态）**；如果要通过 Node.js 按请求提供站点，请选择 **Site（SSR）**。应用已经管理路由和布局时，选择 **Framework**。需要从代码读取发布物时，选择 **SDK**。

选择构建目标和项目类型，然后把任务复制给能访问该项目的编码 Agent。

接入现有应用时，可在 [Framework Agent 快速入门](../framework/agent-quick-start.md)中选择对应框架，再复制任务。

## 你想构建什么？

将文档网站发布到静态托管平台。

## 复制任务

```text
发布一个包含真实指南的静态文档站点。执行构建，验证指南的网页路由和 Markdown 产物。

使用新目录。查看可用的发行版本，仅安装此任务所需的依赖。

先加载与 npm CLI 版本匹配的官方 docs-sdk Skill。阅读 node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md，并按相关参考资料操作。如果尚未安装 CLI，请在临时目录查看对应版本的 @docs-sdk-dev/cli npm tarball。如果该版本没有附带 Skill，就使用它自带的文档、README 和公开类型。

运行 npm create docs-sdk@latest handbook 初始化项目，再运行生成项目自带的脚本。

使用该版本的公开 API。报告执行过的检查、修改过的文件和验证结果的方法。
```

## 手动搭建

按[安装指南](installation.md)搭建项目。选择静态托管或 Site SSR 时，阅读[部署站点](../site/deploy.md)；由应用管理路由时，阅读[在服务器上渲染指南](../framework/rendering.md#render-a-guide-on-the-server)。
