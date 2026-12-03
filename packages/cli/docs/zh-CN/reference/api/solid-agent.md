# @docs-sdk-dev/solid/agent

## 导出 [#exports]

从 `@docs-sdk-dev/solid/agent` 导入。完整签名见已安装入口的 TypeScript 声明。

### DocumentTarget

### createDocsAgent

独立宿主提供读取上下文和它明确授权的操作。

### createDocumentNavigationActions

每次操作都根据宿主当前已授权视图解析，包括软导航之后。

### createPlaygroundActions

在已挂载且打开的视图中公开声明的联机示例属性。执行操作时仍由宿主授权。

### readingAction

对文档阅读界面的访问权限。宿主发送请求或编辑源文件的回调需要独立策略。
