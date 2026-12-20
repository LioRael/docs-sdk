---
description: "把 Islands 布局重画成棉纸上的墨线，配上手绘图标。"
---

# 手绘风格

`sketchTheme` 把 Islands 布局重画成纸上的墨线：浅色模式是棉纸，深色模式是暖炭灰。标题使用内置的 Caveat 字体，面板、代码块和表格带有不规则的墨线描边，二级标题、行内代码和当前页面用荧光笔标出。在 `site/theme.tsx` 中组合它并导入样式表：

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { sketchTheme } from "@docs-sdk-dev/solid/sketch"
import "@docs-sdk-dev/solid/sketch.css"

export default defineTheme({ extends: sketchTheme() })
```

主题自带颜色和字体 token，即 `sketchTokens`。内容组件、菜单、搜索对话框、目录、[Islands 首页布局](/zh-CN/site/authoring/#customize-the-islands-homepage)和 Markdown `layout: home` 首页都使用同样的风格。正文保留默认字体。Caveat 只覆盖拉丁字母，中文标题使用系统里的楷体。

导航条目的 `icon` 如果是主题内置的手绘图标名，就显示对应的图标：`arrow`、`book`、`bulb`、`check`、`chevron`、`close`、`code`、`copy`、`cube`、`danger`、`external`、`folder`、`gear`、`github`、`home`、`important`、`link`、`monitor`、`moon`、`note`、`pen`、`rocket`、`search`、`sparkle`、`star`、`sun`、`tip` 和 `warning`。其他名称不显示图标。`icons` 是名称到函数的映射，函数返回 24 单位、使用 `currentColor` 着色的 SVG，可用来添加新名称或替换已有图标。

`SketchIcon` 可以在你自己的组件中渲染内置图标，例如 `<SketchIcon name="rocket" />`。

要在 React 或 Next 站点中使用手绘风格，从 `@docs-sdk-dev/react/sketch` 组合 `sketchTheme()`，并在根布局导入 `@docs-sdk-dev/react/sketch.css`。`DocsPage` 会应用主题的纸张颜色。
