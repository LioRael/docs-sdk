# @docs-sdk-dev/web/code-block

## 导出 [#exports]

从 `@docs-sdk-dev/web/code-block` 导入。完整签名见已安装入口的 TypeScript 声明。

### AnnotatedCodeLine

### AnnotatedCodeNote

查询的类型或预期的错误，显示在所在行下方，并缩进到对应列。

### AnnotatedCodePiece

一个代码词法单元中的一段文本，附带读者可以看到的类型，以及是否被预期的错误覆盖。

### CodeAnnotation

显示代码中带说明（如类型或错误）的一段范围。偏移量以 UTF-16 码元计。

### CodeAnnotationInput

代码注解器可以注解的围栏代码块。`meta` 是围栏信息字符串中语言之后的部分。

### CodeAnnotations

一个代码块的类型信息。偏移量指向 `code`，即读者看到的代码。

### CodeAnnotator

在构建时注解代码块；返回 undefined 时保持原样。

### CodeSource

### annotatedCodeLines

把带注解的代码拆成多行文本段，供渲染器包装：每段最多带一个类型和一种错误状态。
`tokens` 是每行高亮后的词法单元，拼接起来等于该行文本；不传时每行是一段。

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
