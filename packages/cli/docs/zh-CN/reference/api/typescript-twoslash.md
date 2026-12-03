# @docs-sdk-dev/typescript/twoslash

## 导出 [#exports]

从 `@docs-sdk-dev/typescript/twoslash` 导入。完整签名见已安装入口的 TypeScript 声明。

### TwoslashAnnotation

显示代码中带说明的一段范围。偏移量以 UTF-16 码元计。

### TwoslashAnnotations

Twoslash 在一个代码块中得到的结果，形式与 Site 的代码注解一致。

### TwoslashOptions

### createTwoslashAnnotator

创建代码注解器，对围栏标有 `twoslash` 的每个 TypeScript 或 JavaScript 代码块运行 Twoslash。读者可以看到每个标识符的类型、查询的类型和代码块声明的错误。代码块出现未声明的错误时构建失败，因此发布的示例都能通过类型检查。

### isTwoslashMeta

围栏信息字符串包含 `twoslash` 标记、让代码块启用 Twoslash 时为 true。
