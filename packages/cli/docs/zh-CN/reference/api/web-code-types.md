# @docs-sdk-dev/web/code-types

## 导出 [#exports]

从 `@docs-sdk-dev/web/code-types` 导入。完整签名见已安装入口的 TypeScript 声明。

### mountCodeTypes

为文档中的每个 Twoslash 代码块启用类型提示框，包括本次调用之前未见过的代码块。
多次调用共用同一个提示框；所有调用方的 signal 都中止后，提示框会被移除。
