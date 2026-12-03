# @docs-sdk-dev/solid/content/interactive

## 导出 [#exports]

从 `@docs-sdk-dev/solid/content/interactive` 导入。完整签名见已安装入口的 TypeScript 声明。

### FileTree

### MediaZoom

### ReferencePreview

### createFileTreeBehavior

从树外部操控树，例如全部展开或折叠按钮、文件链接或测试。作为 `controller` 传入。

### createMediaZoomBehavior

从对话框外部打开、关闭或检查状态，例如菜单项、热键、测试或页面上的任意触发器。作为 `controller` 传入。`open()` 在关闭后返回原因及可选返回值。`Payload` 是触发器和 `open()` 传给内容的数据类型。

### createReferencePreviewBehavior

从弹出层外部打开、关闭或检查状态，例如工具栏、热键、测试或外部触发器。作为 `controller` 传入。`Payload` 是触发器及 `open()` 传给内容的数据类型，`Result` 是 `close({ returnValue })` 的返回值类型，也由 `open()` 解析返回。
