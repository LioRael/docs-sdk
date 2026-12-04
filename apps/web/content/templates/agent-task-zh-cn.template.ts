import { content } from "@docs-sdk-dev/core/content"
import { agentTaskTemplate } from "./agent-task.template.ts"

export default agentTaskTemplate({
  goals: {
    "site-static": "Site（静态）",
    "site-ssr": "Site（SSR）",
    framework: "Framework",
    "sdk-read": "SDK（读取）",
    "sdk-publish": "SDK（编译与发布）",
  },
  tasks: {
    "site-static": {
      title: "用 Docs Site 发布一篇真实指南。",
      summary: "生成可部署到静态托管平台的 HTML 和 Markdown。",
      install: "使用 Node.js 22.12+ 和项目的包管理器。",
      run: "在 content/ 下编写真实指南，遵循现有导航约定。在站点目录运行 npm run check 和 npm run build。",
      verify:
        "打开 dist/site/ 中的指南路由，访问一个标题链接并读取对应的 Markdown 产物。报告路由和命令。",
    },
    "site-ssr": {
      title: "用 Docs Site 的按请求渲染提供一篇真实指南。",
      summary: "用 Node.js 提供站点及同一版本的服务端渲染器。",
      install: "使用 Node.js 22.12+，通过 docs --help 确认 build --ssr 和 start 可用。",
      run: "在 content/ 下编写真实指南。运行 npm run check 和 docs build --ssr，再用项目本地命令 docs start 启动该版本。",
      verify:
        "用 curl 请求指南，确认响应 HTML 包含标题和正文。部署时配对同一次构建的 dist/site 和 dist/server。报告实际验证的路由。",
    },
    "sdk-read": {
      title: "从真实文档发布物中读取一个章节。",
      summary: "在程序中读取固定版本的产物，只使用 Reader。",
      install:
        "先运行 npm view @docs-sdk-dev/reader version 确认可用版本，再运行 npm install @docs-sdk-dev/reader。所需版本尚未发布时，安装对应的 Reader tarball。",
      run: "使用 openDocs 打开固定版本的目录，或通过 @docs-sdk-dev/reader/node 的 openPackageDocs 读取包的命名文档导出。从消费包所在目录解析，核对目录的独立版本，再读取对应上下文和章节。参考 https://docs-sdk.dev/zh-CN/sdk/reader/。",
      verify:
        "针对真实发布物运行程序，检查解析到的正文和版本，再请求一个不存在的章节并处理其状态。运行项目检查。",
    },
    "sdk-publish": {
      title: "用代码编译和发布一篇文档。",
      summary: "生成可供独立消费者读取的文档产物。",
      install:
        "确认 Core 与 Reader 的匹配版本均已发布，再运行 npm install @docs-sdk-dev/core @docs-sdk-dev/reader。否则从同一版本的 tarball 集合安装。",
      run: "用 createCompiler 和宿主提供的源文件读取函数编译 Markdown。生成语义索引，通过宿主写出 Markdown 和语义产物。保留文档标识和来源修订。参考 https://docs-sdk.dev/zh-CN/sdk/publication/#compile-a-portable-publication 和已安装的 Core 类型。",
      verify:
        "运行生产端程序，用 Reader 打开生成的清单，验证标识、Markdown 和证据，并验证一次读取失败。报告命令和输出目录。",
    },
  },
  hosts: {
    solid: {
      title: "在 Solid 2 应用中渲染一篇真实文档。",
      scaffold:
        "运行 npm create vite@latest handbook -- --template solid-ts。在 handbook 中使用 @solidjs/vite-plugin，按 https://docs-sdk.dev/zh-CN/framework/vite/ 接入 Solid 2。",
      install:
        "为 solid-js 和 @solidjs/web 使用兼容的 2.x 版本。运行 npm install @docs-sdk-dev/solid @docs-sdk-dev/reader 安装适配器。",
      run: "在宿主路由中挂载 DocsProvider，使用 @docs-sdk-dev/solid/document 中的 Document 渲染，保留宿主布局和会话。参考 https://docs-sdk.dev/zh-CN/framework/rendering/#render-a-guide-on-the-server。",
      verify:
        "运行宿主类型检查和生产构建。用浏览器打开文章和一个标题链接，验证一个原生 Solid 控件。宿主使用 SSR 时，检查响应 HTML。",
    },
    react: {
      title: "在 React 应用中渲染一篇真实文档。",
      scaffold:
        "按 https://docs-sdk.dev/zh-CN/framework/hosts/ 的步骤运行源码中的脚手架并传入 --framework react，再安装同一版本的 tarball。",
      install:
        "使用 React 19。运行 npm view @docs-sdk-dev/react version 确认适配器可用。所需版本尚未发布时，按 https://docs-sdk.dev/zh-CN/framework/hosts/ 中的步骤安装同一版本的 tarball。",
      run: "在服务端读取已编译的发布物。在宿主路由中用 @docs-sdk-dev/react/server 的 DocsPage 渲染，从客户端入口引入交互部件。参考 https://docs-sdk.dev/zh-CN/framework/hosts/。",
      verify:
        "运行宿主类型检查和生产构建。请求路由，确认 HTML 包含正文和标题锚点，再验证一个原生 React 控件。",
    },
    next: {
      title: "在 Next.js App Router 中渲染一篇真实文档。",
      scaffold:
        "按 https://docs-sdk.dev/zh-CN/framework/hosts/ 的步骤运行源码中的脚手架并传入 --framework next，再安装同一版本的 tarball。",
      install:
        "使用 Next.js 16 和 React 19。通过 npm view 确认 @docs-sdk-dev/next 和 @docs-sdk-dev/react 都有对应版本。否则按 https://docs-sdk.dev/zh-CN/framework/hosts/ 中的步骤安装匹配的 tarball。",
      run: "在 App Router 中调用 @docs-sdk-dev/next/server 的 createDocs 和 publicPublication，通过 Server Component 渲染文档，在 Client Component 中处理事件。参考 https://docs-sdk.dev/zh-CN/framework/hosts/。",
      verify:
        "运行类型检查、生产构建并启动。请求文章及其标题链接，在浏览器里验证一个完成 hydration 的控件。",
    },
  },
  newProjects: {
    site: "运行 npm create docs-sdk@latest handbook，再运行 cd handbook 和 npm install。",
    framework: "在新目录创建应用，按该模板的步骤安装依赖。",
    sdk: "在新目录运行 npm init -y。",
  },
  guidance: {
    site: "遵循 docs-site Skill，阅读与安装版本匹配的手册。使用 docs.config.ts 和 content/ 约定。改动后运行站点检查和构建。",
    framework:
      "遵循 docs-framework Skill。使用宿主的原生适配器，保留路由、布局、渲染与服务端和客户端边界。改动后运行宿主检查和构建。",
    sdk: "遵循 docs-sdk Skill，阅读已安装版本的手册和公开类型。保留语义标识与来源，验证产物和错误处理。",
  },
  manual: {
    site: "按[安装指南](/zh-CN/get-started/installation/)创建项目，再选择[部署方式](/zh-CN/site/deploy/)。",
    framework: "按[选择 Web 宿主](/zh-CN/framework/hosts/)安装并渲染文档。",
    sdk: "按[读取固定版本的发布物](/zh-CN/sdk/reader/)或[发布文档](/zh-CN/sdk/publication/)操作。",
  },
  goalTitle: "你想构建什么？",
  taskTitle: "复制任务",
  manualTitle: "手动搭建",
  setup: "使用现有锁文件对应的包管理器。下列命令以 npm 为例。",
  useHostSelector: "接入 Framework 时，在页面顶部选择 SolidJS、React 或 Next.js。",
  frameworkShortcut: content.paragraph([
    "此任务使用 SolidJS。使用 React 或 Next.js 时，请打开",
    content.link("/zh-CN/framework/agent-quick-start/", "Framework 的 Agent 快速开始"),
    "。",
  ]),
  newProject: "新项目",
  existingProject: "现有项目",
  inspect: "检查现有包清单和脚本，保留当前版本、路由和脚本。在负责文档的工作区包内操作。",
  integrateSite:
    "仓库尚无 Docs Site 项目时，在空的工作区目录运行 npm create docs-sdk@latest apps/handbook，并用仓库的包管理器安装。",
  skill: (name) =>
    `运行 npx skills@latest add LioRael/docs-sdk --skill ${name}。在当前会话打开安装后的 ${name}/SKILL.md，遵循对应版本的任务参考。`,
  agents: (name, guidance) =>
    `在项目或负责文档的工作区包中创建或更新 AGENTS.md，保留现有规则。原位更新同名区块，若无则追加一次：\n   <!-- ${name}:start -->\n   ${guidance}\n   <!-- ${name}:end -->`,
})
