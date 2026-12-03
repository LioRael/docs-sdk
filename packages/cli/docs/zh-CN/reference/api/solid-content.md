# @docs-sdk-dev/solid/content

## 导出 [#exports]

从 `@docs-sdk-dev/solid/content` 导入。完整签名见已安装入口的 TypeScript 声明。

### Accordion

### ApiReference

### Callout

### Cards

### CodeBlock

### CodeGroup

### CodeSource

### Content

### ContentTabs

### FileList

### Heading

### Media

### NativeContent

### NativeContentProps

### NativePageProps

### PackageInstall

### Playground

### Reference

### ReferenceTarget

### ResolvedReference

### Steps

### Table

### TypeTable

### buildRequest

将要发送的 URL、请求头和正文。空的可选值省略，无效 JSON 正文会返回带 `field: "body"` 的错误，供面板定位。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### createAccordionBehavior

从手风琴外部打开或关闭条目，例如通过全部展开按钮、指向问题的链接或测试。作为 `controller` 选项传入。

### createApiRequestBehavior

### createChoiceBehavior

### createCodeBlockBehavior

### createContentTabsBehavior

从选项卡之外选择并查看状态，例如快捷键、页面上的其他链接、URL 或测试。作为 `controller` 选项传入。

### createHeadingBehavior

### createPlaygroundBehavior

### createReferenceBehavior

根据宿主当前的 Reader 解析。打开链接无需读取文章正文。

### credentialKey

### initialValues

各字段的初始值取自参数示例和正文示例。凭据初始为空。

### parameterKey

字段键为 `param:<in>:<name>`、`credential:<scheme>`、Basic 所用的 `credential:<scheme>:password`，以及 `body`。

### useNativePage
