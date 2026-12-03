# @docs-sdk-dev/web/code-block

## 导出 [#exports]

从 `@docs-sdk-dev/web/code-block` 导入。完整签名见已安装入口的 TypeScript 声明。

### CodeAnnotation

显示代码中带说明（如类型或错误）的一段范围。偏移量以 UTF-16 码元计。

### CodeAnnotationInput

代码注解器可以注解的围栏代码块。`meta` 是围栏信息字符串中语言之后的部分。

### CodeAnnotations

一个代码块的类型信息。偏移量指向 `code`，即读者看到的代码。

### CodeAnnotator

在构建时注解代码块；返回 undefined 时保持原样。

### CodeSource

### codeAnnotationAttribute

标记代码块中用于注解代码的文本（如查询的类型），复制时会排除这些文本。

### codeBlockLines

### codeCopyPlacement

### codeCopyText

### codeFrameAttribute

### codeLineIndex

### createCodeBlockStore

### defaultCodeLineNumbers

### displayedCode

读者从渲染后的代码块复制的文本：只有代码，不含注解。

### isPlainCode
