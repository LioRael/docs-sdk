# @docs-sdk-dev/solid/content/api-request

## 导出 [#exports]

从 `@docs-sdk-dev/solid/content/api-request` 导入。完整签名见已安装入口的 TypeScript 声明。

### BuiltRequest

### PanelCredential

### PanelParameter

把面板属性和读者输入转换为试运行请求。逻辑不依赖 DOM，可以独立测试。属性来源为 `@docs-sdk-dev/openapi` 的 `requestPanel`，此处只依赖其结构。

### PanelProps

### PanelText

### RequestResult

### RequestSnapshot

### buildRequest

将要发送的 URL、请求头和正文。空的可选值省略，无效 JSON 正文会返回带 `field: "body"` 的错误，供面板定位。

### createApiRequestBehavior

### credentialKey

### formatBody

供读取的响应正文。如果响应声明为 JSON 且能解析，则输出缩进后的 JSON；否则保留收到的内容。

### initialValues

各字段的初始值取自参数示例和正文示例。凭据初始为空。

### parameterKey

字段键为 `param:<in>:<name>`、`credential:<scheme>`、Basic 所用的 `credential:<scheme>:password`，以及 `body`。

### parseRequestPanel

### requestPanelFields
