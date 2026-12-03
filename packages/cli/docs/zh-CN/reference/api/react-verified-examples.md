# @docs-sdk-dev/react/verified-examples

## 导出 [#exports]

从 `@docs-sdk-dev/react/verified-examples` 导入。完整签名见已安装入口的 TypeScript 声明。

### VerifiedExamplesOptions

Solid 和 React 已验证示例插件共用的选项。

### exampleOutcome

示例跨所有变体的结果。任一失败则整体失败，只有全部通过才算通过。

### verifiedExamplesTheme

在每个经过验证的示例后显示徽标，列出检查项和运行时的确切软件版本，标记和样式表与 Site 插件相同。发布结果携带记录的检查，因此构建时项目中需要有 `docs verify-examples` 的报告：`defineTheme({ extends: verifiedExamplesTheme() })`。
