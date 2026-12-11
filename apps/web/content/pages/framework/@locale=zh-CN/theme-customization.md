---
description: "排列阅读控件，为 Solid 和 React Site 打包主题。"
---

# 自定义并共享主题

## 排列阅读控件 [#order-reading-controls]

在 `docs.config.ts` 中声明 `runtime`、`detail` 和 `display` 阅读偏好维度，为它们设置有限选项和默认值。把下面的主题保存到 Solid starter 的 `site/theme.tsx`。只保留第一项即可显示一个控件，也可以按所需顺序添加其余两项。抽屉加入了另一个 runtime 控件，和桌面控件共用选择。

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "navigation.filters": ({ dimensionControls }) => (
      <>
        {dimensionControls?.("navigation.filters", "runtime")}
        {dimensionControls?.("navigation.filters", "detail")}
        {dimensionControls?.("navigation.filters", "display")}
      </>
    ),
    "navigation.drawer": ({ children, dimensionControls }) => (
      <>
        {children}
        {dimensionControls?.("drawer", "runtime")}
      </>
    ),
  },
})
```

在窄屏打开抽屉，用键盘选择运行时并关闭弹层，焦点回到当前控件。调整为桌面宽度，核对两个位置显示同一个值。React Site starter 使用 React 的主题导入路径。

## 为两个渲染器打包主题 [#package-a-theme]

在独立包中加入下面的 `package.json` 和两份 Solid 文件。`react.mjs` 和 `react.d.mts` 改从 `@docs-sdk-dev/react/theme` 导入，声明类型改用 `ReactDocsTheme`。带有 JSX 的主题需要把各框架原生模块构建成 JavaScript 和类型声明，并让每个导出指向对应产物。运行 `npm pack`，在两个 Site starter 中分别安装压缩包并用各自的渲染器构建。验证两个使用方后，按常规 npm 流程发布。

```json title="package.json" docs-values
{
  "name": "@acme/reading-theme",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    "./solid": { "types": "./solid.d.mts", "default": "./solid.mjs" },
    "./react": { "types": "./react.d.mts", "default": "./react.mjs" }
  },
  "files": ["solid.mjs", "solid.d.mts", "react.mjs", "react.d.mts"],
  "peerDependencies": {
    "@docs-sdk-dev/solid": "{{docsThemePeers#solid}}",
    "@docs-sdk-dev/react": "{{docsThemePeers#react}}"
  },
  "peerDependenciesMeta": {
    "@docs-sdk-dev/solid": { "optional": true },
    "@docs-sdk-dev/react": { "optional": true }
  }
}
```

```js title="solid.mjs"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({ tokens: { colors: { accent: "#4758ae" } } })
```

```ts title="solid.d.mts"
import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"

declare const theme: SolidDocsTheme
export default theme
```

要在本地覆盖已安装的 Solid 主题，按下方编写 `site/theme.tsx`。基础主题继续提供其它插槽和令牌，本地文件决定强调色和文章后的链接。React 版本导入 `@acme/reading-theme/react` 以及 React 的 `defineTheme`。

```tsx title="site/theme.tsx"
import base from "@acme/reading-theme/solid"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  extends: base,
  tokens: { colors: { accent: "#334cb3" } },
  slots: { "article.after": () => <a href="/support/">Support</a> },
})
```
