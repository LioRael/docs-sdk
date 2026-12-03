import { agentTaskTemplate } from "./agent-task.template.ts"

export default agentTaskTemplate({
  goals: {
    Site: {
      label: "Site（静态）",
      summary: "将文档网站发布到静态托管平台。",
      task: "发布一个包含真实指南的静态文档站点。执行构建，验证指南的网页路由和 Markdown 产物。",
    },
    "Site SSR": {
      label: "Site（SSR）",
      summary: "在 Node.js 服务器上运行文档网站。",
      task: "使用 Docs Site 内置的按请求 SSR 提供一篇真实指南。先通过 docs --help 确认可用的 SSR 命令，再运行 docs build --ssr 和 docs start。用 curl 请求指南，确认响应 HTML 包含指南的标题和正文。",
    },
    Framework: {
      label: "Framework",
      summary: "在应用现有的路由中渲染已发布的文档。",
      task: "使用宿主应用的原生适配器渲染一篇真实文档。阅读 Web 宿主选型指南，在 Solid、React 或 Next.js 中选用与应用匹配的适配器，然后在应用自己的路由和布局中渲染编译后的指南。请求该路由，确认服务器响应包含指南正文。运行宿主应用的类型检查和生产构建。",
    },
    SDK: {
      label: "SDK",
      summary: "从程序中读取已经发布的文档。",
      task: "编写小程序，读取已发布文档中的一个章节。验证返回的内容，并检查请求不存在的章节时会收到什么结果。",
    },
  },
  goalTitle: "你想构建什么？",
  taskTitle: "复制任务",
  newProject: "新项目",
  existingProject: "现有项目",
  existingInstructions:
    "检查当前仓库、包管理器、已安装版本和现有文档。保留可用的路由、脚本和 AGENTS.md。",
  newInstructions: "使用新目录。查看可用的发行版本，仅安装此任务所需的依赖。",
  skill:
    "先加载与 npm CLI 版本匹配的官方 docs-sdk Skill。阅读 node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md，并按相关参考资料操作。如果尚未安装 CLI，请在临时目录查看对应版本的 @docs-sdk-dev/cli npm tarball。如果该版本没有附带 Skill，就使用它自带的文档、README 和公开类型。",
  scaffold: "运行 npm create docs-sdk@latest handbook 初始化项目，再运行生成项目自带的脚本。",
  report: "使用该版本的公开 API。报告执行过的检查、修改过的文件和验证结果的方法。",
  manualTitle: "手动搭建",
  manual:
    "按[安装指南](/zh-CN/get-started/installation/)搭建项目。选择静态托管或 Site SSR 时，阅读[部署站点](/zh-CN/site/deploy/)；由应用管理路由时，阅读[在服务器上渲染指南](/zh-CN/framework/rendering/#render-a-guide-on-the-server)。",
})
