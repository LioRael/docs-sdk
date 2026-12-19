---
description: "排列阅读控件，为 Solid 和 React Site 打包主题。"
---

# 自定义并共享主题

## 限定主题的样式范围 [#keep-styles-within-the-document]

内置样式使用 CSS `@scope`。Docs SDK 只给自身的控件和正文应用样式，不会给宿主应用里与文档并列的区域应用样式。如果整个页面都由文档拥有，可以在 `html` 上加 `data-docs-site-root`，启用页面背景等整页样式。嵌入其他应用时不要加这个标记。

实时示例和预览快照默认保留自己的组件样式。如果示例用来展示 Docs SDK 组件，请设置 `preview: { theme: "inherit" }`，让实时输出和首帧使用当前文档主题。其他自定义区域可以用 `data-docs-style-isolate` 截止 SDK 的样式匹配。如果还需要让示例自己的 CSS 不影响外部页面，请设置 `preview.isolated: true`，并为示例提供独立样式。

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
