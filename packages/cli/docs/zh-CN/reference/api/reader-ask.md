# @docs-sdk-dev/reader/ask

## 导出 [#exports]

从 `@docs-sdk-dev/reader/ask` 导入。完整签名见已安装入口的 TypeScript 声明。

### AskHandlerOptions

### AskInput

### AskResponse

问题处理器返回的答案，以及交给它作为依据的章节。

### AskSource

可供回答引用的章节，按相关性排序。

### createAskHandler

Ask AI 插件的 fetch 风格处理器。接收 `POST { question, context? }`，用发布物搜索索引查找匹配章节，读取 Markdown，再返回 `{ answer, sources }`。调用模型由应用负责。将处理器挂载在传给 `askAiTheme` 的 `endpoint`。
