---
description: "让读者按名称筛选页内目录，直接跳到函数、类型或接口。"
---

# 用 Reference 主题浏览 API

如果读者经常在同一模块内查找函数，可以在 `docs.config.ts` 中为 Solid 或 React Site 启用 Reference 主题。

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { theme: { preset: "reference" } },
})
```

打开一个包含多个标题的页面。左栏列出文档，中栏列出当前页面的标题，右栏保留完整正文。输入部分名称，按 Enter 跳到首个匹配项，或用方向键选择后按 Enter。滚动正文时，中栏会跟随当前标题。窄屏下可以分别展开文档导航和页内目录。顶栏搜索仍可查找其他页面。

## 只在 API 页面启用 [#limit-the-theme]

如果指南需要保留原布局，把上面的 `theme` 换成 `{ referenceScopes: ["api"] }`。这会为 `api` 和 `api/client` 等子范围启用浏览器。填写文档范围，省略 URL 前缀。自定义布局优先。页面没有中栏时，检查是否启用了目录，以及文档是否有可见的目录项。

## 自定义目录项 [#customize-entries]

中栏使用文档已有的锚点。例如，`std.text` 页面把 `std.text.trim` 显示为 `trim`，完整名称仍可用于筛选。要添加类型提示，在 `site/theme.tsx` 的 `defineTheme` 中提供 `referenceEntry`。例如，`referenceEntry: ({ anchor }) => anchor === "trim" ? { detail: "fn" } : undefined` 只会标注该锚点。回调也可以返回 `label` 修改显示文字。
