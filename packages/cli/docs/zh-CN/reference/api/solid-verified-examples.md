# @docs-sdk-dev/solid/verified-examples

## 导出 [#exports]

从 `@docs-sdk-dev/solid/verified-examples` 导入。完整签名见已安装入口的 TypeScript 声明。

### VerifiedExamplesOptions

Solid 和 React 已验证示例插件共用的选项。

### exampleOutcome

示例跨所有变体的结果。任一失败则整体失败，只有全部通过才算通过。

### verifiedExamplesTheme

在每个经验证的示例后显示徽标，列出验证项和准确的软件版本。默认主题不显示徽标。构建包含 `docs verify-examples` 报告时，可用 `defineTheme({ extends: verifiedExamplesTheme() })` 合入主题。
