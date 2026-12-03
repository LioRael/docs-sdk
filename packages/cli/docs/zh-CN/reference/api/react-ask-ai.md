# @docs-sdk-dev/react/ask-ai

## 导出 [#exports]

从 `@docs-sdk-dev/react/ask-ai` 导入。完整签名见已安装入口的 TypeScript 声明。

### AskAiOptions

### askAiTheme

在每个页面角落添加 Ask AI 按钮，打开用于询问文档的对话框，标记和样式表与 Site 插件相同：`defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })`。每个问题都会带上页面的版本信息，例如语言。脚本运行前按钮保持隐藏。
