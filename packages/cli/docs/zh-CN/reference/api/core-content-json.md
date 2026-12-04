# @docs-sdk-dev/core/content-json

## 导出 [#exports]

从 `@docs-sdk-dev/core/content-json` 导入。完整签名见已安装入口的 TypeScript 声明。

### ContentJsonEdit

### PositionalContentJsonEdit

### decodePageEnvelope

使用与原生内容块相同的重复键和严格 JSON 规则解码页面信封。

### inspectContentJsonBlocks

按源文件顺序枚举手写内容块，包括本地拥有的嵌套块，范围使用 UTF-16 偏移。

### locateContentJsonValue

解析原生内容块或嵌套 JSON 值的确切源码范围。

### parseContentJson

解码原生内容，并提供顶层块的确切 UTF-16 源范围。

### parseJsonObject

Decode a JSON object and report duplicate properties at their original source lines.

### replaceContentJsonBlock

只有定位到的源码片段仍匹配已复核文本时才应用替换。

### reviewContentJsonEdit

预览当前的确切文本片段并验证候选内容，同时保留块的标识。

### upgradeContentJson

预览手写内容树中各已注册块或标注的升级。只修改已迁移的属性和版本字段。

### upgradeContentJsonDocument

预览迁移到原生 JSON v2，升级后每个顶层块有稳定的编辑地址。
