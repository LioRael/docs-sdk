# Framework Agent 快速入门

在应用自己的路由中渲染文档。先在页首选择框架，再选择项目类型。

把真实的帮助文章和应用负责的目标路由交给 Agent。提示词会要求它用所选适配器渲染，并验证一个标题链接和一个原生控件。

## 你想构建什么？

接入 Framework 时，在页面顶部选择 SolidJS、React 或 Next.js。

## 复制任务

```text
在 Solid 2 应用中渲染一篇真实文档。

1. 在新目录创建应用，按该模板的步骤安装依赖。 运行 npm create vite@latest handbook -- --template solid-ts。在 handbook 中使用 @solidjs/vite-plugin，按 https://docs-sdk.dev/zh-CN/framework/vite/ 接入 Solid 2。 使用现有锁文件对应的包管理器。下列命令以 npm 为例。 为 solid-js 和 @solidjs/web 使用兼容的 2.x 版本。运行 npm install @docs-sdk-dev/solid @docs-sdk-dev/reader 安装适配器。
2. 运行 npx skills@latest add LioRael/docs-sdk --skill docs-framework。在当前会话打开安装后的 docs-framework/SKILL.md，遵循对应版本的任务参考。
3. 在项目或负责文档的工作区包中创建或更新 AGENTS.md，保留现有规则。原位更新同名区块，若无则追加一次：
   <!-- docs-framework:start -->
   遵循 docs-framework Skill。使用宿主的原生适配器，保留路由、布局、渲染与服务端和客户端边界。改动后运行宿主检查和构建。
   <!-- docs-framework:end -->
4. 在宿主路由中挂载 DocsProvider，使用 @docs-sdk-dev/solid/document 中的 Document 渲染，保留宿主布局和会话。参考 https://docs-sdk.dev/zh-CN/framework/rendering/#render-a-guide-on-the-server。
5. 运行宿主类型检查和生产构建。用浏览器打开文章和一个标题链接，验证一个原生 Solid 控件。宿主使用 SSR 时，检查响应 HTML。
```

## 手动搭建

按[选择 Web 宿主](hosts.md)安装并渲染文档。
