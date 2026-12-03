# @docs-sdk-dev/solid/page-actions

## 导出 [#exports]

从 `@docs-sdk-dev/solid/page-actions` 导入。完整签名见已安装入口的 TypeScript 声明。

### PageActionsOptions

### pageActionsTheme

页面标题下的操作。Copy page 复制发布的 Markdown，Open in ChatGPT 或 Claude 会让相应助手读取它。用 `defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.org" }) })` 接入项目主题。带访问规则的页面隐藏这些操作，避免把地址发送给助手。
