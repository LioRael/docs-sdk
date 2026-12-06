# 快速开始

为编码 Agent 选择任务和项目类型。可以让 Agent 构建站点、接入应用，或从代码读取和发布文档。

独立 Docs Site 默认使用 Solid 2。要选择 React，请按[安装指南](installation.md)设置渲染器。如果路由由应用负责，请参考 [Framework 宿主指南](../framework/hosts.md)。

## 你想构建什么？

生成可部署到静态托管平台的 HTML 和 Markdown。

## 复制任务

```text
用 Docs Site 发布一篇真实指南。

1. 运行 npm create docs-sdk@latest handbook，再运行 cd handbook 和 npm install。 使用现有锁文件对应的包管理器。下列命令以 npm 为例。 使用 Node.js 22.12+ 和项目的包管理器。
2. 运行 npx skills@latest add LioRael/docs-sdk --skill docs-site。在当前会话打开安装后的 docs-site/SKILL.md，遵循对应版本的任务参考。
3. 在项目或负责文档的工作区包中创建或更新 AGENTS.md，保留现有规则。原位更新同名区块，若无则追加一次：
   <!-- docs-site:start -->
   遵循 docs-site Skill，阅读与安装版本匹配的手册。使用 docs.config.ts 和 content/ 约定。改动后运行站点检查和构建。
   <!-- docs-site:end -->
4. 在 content/ 下编写真实指南，遵循现有导航约定。在站点目录运行 npm run check 和 npm run build。
5. 打开 dist/site/ 中的指南路由，访问一个标题链接并读取对应的 Markdown 产物。报告路由和命令。
```

## 手动搭建

按[安装指南](installation.md)创建项目，再选择[部署方式](../site/deploy.md)。

按[选择 Web 宿主](../framework/hosts.md)安装并渲染文档。

按[读取固定版本的发布物](../sdk/reader.md)或[发布文档](../sdk/publication.md)操作。
