# @docs-sdk-dev/solid/ask-ai

## 导出 [#exports]

从 `@docs-sdk-dev/solid/ask-ai` 导入。完整签名见已安装入口的 TypeScript 声明。

### AskAiOptions

### askAiTheme

在各页面角落显示 Ask AI 按钮，打开文档问答对话框。用 `defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })` 接入主题，并提供对应端点。Site 客户端启动后按钮才可见。同一语言的页面使用相同标记，可保留软导航。
