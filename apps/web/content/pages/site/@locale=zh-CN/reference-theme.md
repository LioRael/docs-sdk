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

例如，把手写的 Markdown 放在 `content/pages/guide/start.md`，把生成的接口放在 `api` 范围。在开发版中，如果当前版本的导航同时包含这两类页面，内置顶栏会显示「指南」和「API」。切换时打开目标分区的首个可见页面。指南保留普通阅读布局，API 页面显示模块、符号和正文。只有一种页面时，顶栏省略切换入口。

在 `site.theme` 中可以分别设置外观和指南侧栏。默认值为 `referenceStyle: "classic"` 和 `guideSidebar: "auto"`。将外观设为 `"islands"`，两个分区都会使用默认主题的面板间距和配色。

```ts
export default {
  site: {
    theme: {
      referenceScopes: ["api"],
      referenceStyle: "classic",
      guideSidebar: true,
    },
  },
}
```

使用 `"auto"` 时，当前版本有至少两篇可见指南才会显示侧栏。设为 `true` 时，只有一篇指南也会显示。设为 `false` 可关闭自动侧栏。目录保留文件夹层级，排除 API 范围，在小屏上以菜单展开。自定义侧栏视图和页面单独指定的设置优先。

## 自定义目录项 [#customize-entries]

中栏使用文档已有的锚点。例如，`std.text` 页面把 `std.text.trim` 显示为 `trim`，完整名称仍可用于筛选。要添加类型提示，在 `site/theme.tsx` 的 `defineTheme` 中提供 `referenceEntry`。例如，`referenceEntry: ({ anchor }) => anchor === "trim" ? { detail: "fn" } : undefined` 只会标注该锚点。回调也可以返回 `label` 修改显示文字。

## 分组显示模块和版本 [#module-navigation]

使用开发版时，在 `site/theme.tsx` 中添加 `reference` 回调。把示例路径换成站点实际路由。React 项目从 `@docs-sdk-dev/react/theme` 导入 `defineTheme`。

```ts twoslash
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  reference: () => ({
    brand: "Library",
    caption: "API",
    home: "/api/text/",
    version: "0.8.0",
    modules: [{ group: "Data", label: "std.text", href: "/api/text/", count: 2 }],
    links: [{ label: "Examples", href: "/examples/" }],
  }),
})
```

打开 `/api/text/`，顶栏会在库名旁显示版本，Data 分组下会显示模块和数量。手机上可以用下拉菜单切换模块。省略 `modules` 可保留站点导航。

用回调参数的 `document.route` 选择页面数据。按符号标题展示的模块页用 `kind: "module"`，示例页用 `"guide"`，版本对比页用 `"changes"`。模块名显示在中栏标题处，需要保留的简介请放入中栏描述。省略 `kind` 可保留常规正文布局。传入 `entries` 可替换自动生成的目录，每项填写已有的 `anchor` 和显示名称 `label`，还可以用 `detail` 补充说明，用 `tone` 的 `"added"` 或 `"removed"` 标识增删。用 `keywords` 为纯文本代码块中的标识符着色。

顶栏默认使用站点搜索。若要搜索独立的符号目录，设置 `searchIndex: { url: "/symbols.json" }`，并发布形如 `[["std.text.trim", "fn", "/api/text/#trim", "移除空白"]]` 的 JSON 数组。链接应与站点同源。按 `/` 输入 `trim`。如果打开匹配项后停在页首，请确认目标页存在 `trim` 锚点。
