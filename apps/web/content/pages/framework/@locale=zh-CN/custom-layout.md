---
description: "在应用的路由和会话内组合正文、导航、目录与阅读控件。"
---

# 构建自定义文档布局

先在服务端解析文档，再把标题、正文和导航组合到现有应用布局中。要先接入运行时，请按照[宿主配置](/zh-CN/framework/hosts/)操作。每个文档入口都要保留普通链接，这样直接访问、浏览器后退和客户端水合前的点击都可用。

## 接入页内目录 [#attach-an-outline]

使用当前文档解析后的目录。目录视图声明了分组时，再渲染嵌套分组。用发布物中的锚点值生成链接。在 React 或 Next.js 的嵌套滚动面板中跟踪页内目录时，在服务端 `Document.Root` 启用 `trackOutline`，并在实际滚动的面板上加 `data-docs-scroll-root`。用已解析的锚点构建目录，再将它放进同一个文档根节点。

```tsx
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"
import { Document } from "@docs-sdk-dev/react/server"

export function ReadingPane({ document }: { document: CompiledDocument }) {
  return (
    <Document.Root trackOutline>
      <div data-docs-scroll-root style={{ maxHeight: "70vh", overflowY: "auto" }}>
        <Document.Title document={document} />
        <Document.Content document={document} />
      </div>
    </Document.Root>
  )
}
```

在应用中托管 Solid 文档时，通过 `Document.Root` 的 `scrollRoot` 属性传入滚动元素。

从目录点击、在新标签页打开，以及从客户端水合前复制链接，分别验证同一个标题。目录中隐藏的标题仍然可以在正文里保留有效锚点。

## 添加搜索和阅读控件 [#add-search-and-reading-controls]

搜索后端应使用与当前页面相同的授权发布视图。用[搜索部件](/zh-CN/framework/hosts/#share-a-theme-across-hosts)组成输入框和结果列表。将异步结果限定在发出请求时的查询和所选版本，并提供加载、无结果和错误状态。切换路由时，将读者留在新文章中，避免把焦点交还给已经移除的输入框。

将[阅读偏好和反馈](/zh-CN/framework/reading/)放在对应文章附近。宿主负责接收反馈。提交端点应执行权限检查，并接收文档标识与已解析的版本，方便在下一次发布后仍能准确理解反馈。

## 应用原生主题 [#apply-a-native-theme]

用共享令牌配置排版、界面底色和状态色，用宿主框架的 `defineTheme` 定义具名区域和自定义渲染器。Next.js 的服务端布局可以在客户端控件水合前应用生成的令牌 CSS。只把需要浏览器状态的最小部分放进客户端组件。分别在浅色和深色外观下打开带片段的 URL，检查首次渲染。

在 Site starter 中创建 `site/theme.tsx`，从当前渲染框架的主题入口导入 `defineTheme`。独立 React 或 Next.js starter 则直接编辑 `site/theme.mjs`。这些 starter 用同一个主题渲染文档并生成首屏令牌样式。在文件中设置 `tokens: { colors: { accent: "#4758ae" } }` 即可更改强调色，并保留默认阅读布局。

## 编排完整布局 [#arrange-the-complete-layout]

需要自行安排主要阅读区域时，替换 `Layout`。下面的 Site 示例保留搜索、导航、正文和页内目录。将它保存为 `site/theme.tsx`，然后在 starter 中运行 `npm run dev`。

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  Layout: ({ regions }) => (
    <>
      {regions.header()}
      {regions.search()}
      <div class="layout" data-docs-layout="">
        {regions.navigation()}
        {regions.article()}
        {regions.outline()}
      </div>
      {regions.footer()}
    </>
  ),
})
```

React Site 使用 `@docs-sdk-dev/react/theme` 和 `className`。已发布的正文与控件仍由 `regions` 提供。自定义布局决定这些区域的位置，包括容纳各阅读列的容器。

## 自定义主题插槽 [#customize-individual-theme-slots]

用 `defineTheme` 修改指定插槽，保留默认布局。省略的插槽继承上一层。传入组件可以替换插槽，也可以渲染 `children` 来包裹默认内容。把插槽设为 `null` 会移除其内容。

```tsx
import { defineTheme, staticRegion } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "brand.after": staticRegion(() => <a href="/status/">Service status</a>),
    "header.end": staticRegion(({ children }) => <div class="header-controls">{children}</div>),
    "article.before": ({ document }) => <p>Guide {document.identity.id}</p>,
    "outline.actions": null,
  },
})
```

React 从 `@docs-sdk-dev/react/theme` 导入同一组 API。品牌、头部和导航插槽位于 Site 的持久布局中。组件在不同文档间渲染相同标记时，可用 `staticRegion` 标记。正文和目录插槽跟随当前文档。默认 Site 支持在软导航时更新页面作用域的样式和令牌。更换持久布局内容或使用自定义布局时，可能需要整页加载。

Site 把当前可用的版本、偏好和语言控件放在 `navigation.filters` 中。将插槽设为 `null` 可以隐藏自动控件，通过 `dimensionControls?.("header", "framework")` 可以放置指定维度。令牌预设控制外观。Solid 站点可使用 `site.theme.skin: "fumadocs"` 选择 Fumadocs 外观。

默认 Site 主题用 `navigation.drawer` 在移动端导航菜单中放置链接和控件。例如，`"navigation.drawer": ({ dimensionControls }) => dimensionControls?.("drawer", "framework")` 会在菜单中加入框架控件。它与其他区域中的同名控件共享阅读选择。

如果 Framework 宿主自行装配区域，可从对应框架的 theme 入口导入 `DocsRegion`。将插槽组件作为 `override` 传入，同时传入当前区域的属性和默认子内容，即可沿用同样的插槽规则。

`DocsPage`、`DocsPanel`、`DocsEmbed` 和 `DocsDialog` 会按文档的 `rendererProfile` 将主题的 `renderers` 应用到已发布的 HTML。自行组装阅读界面时，可以直接向 `Document.Content` 传入 `theme`，并设置 `format="auto"` 读取编译结果。用 `renderDefault()` 包裹原元素可保留它的锚点。用 `renderIslandFallback()` 自定义交互示例的静态预览时，会保留客户端挂载点和原始子内容。缺少渲染计划的旧版发布物仍会显示已发布的 HTML。

使用 `site.theme.cssMode: "extend"` 可在默认皮肤之后加载 `site/style.css`。选择 `"replace-skin"` 时，该文件提供外观样式，并可使用生成的全局和作用域 CSS 令牌。如果样式表也自行提供所有令牌，使用 `"replace"`。两种替换模式都需要 `site/style.css`。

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

在独立包中加入下面的 `package.json`。用下方的 Solid 示例创建 `solid.mjs`。在 `react.mjs` 中改用 `@docs-sdk-dev/react/theme` 的导入。带有 JSX 的主题需要把各框架原生模块构建成 JavaScript，并让每个导出指向对应产物。运行 `npm pack`，在两个 Site starter 中分别安装压缩包并用各自的渲染器构建。验证两个消费者后，按常规 npm 流程发布。

```json
{
  "name": "@acme/reading-theme",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    "./solid": "./solid.mjs",
    "./react": "./react.mjs"
  },
  "files": ["solid.mjs", "react.mjs"],
  "peerDependencies": {
    "@docs-sdk-dev/solid": "^0.4.0",
    "@docs-sdk-dev/react": "^0.4.0"
  },
  "peerDependenciesMeta": {
    "@docs-sdk-dev/solid": { "optional": true },
    "@docs-sdk-dev/react": { "optional": true }
  }
}
```

```js
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({ tokens: { colors: { accent: "#4758ae" } } })
```

要在本地覆盖已安装的 Solid 主题，按下方编写 `site/theme.tsx`。基础主题继续提供其它插槽和令牌，本地文件决定强调色和文章后的链接。React 版本导入 `@acme/reading-theme/react` 以及 React 的 `defineTheme`。

```tsx
import base from "@acme/reading-theme/solid"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  extends: base,
  tokens: { colors: { accent: "#334cb3" } },
  slots: { "article.after": () => <a href="/support/">Support</a> },
})
```

## 设置 Site 主题的作用域 [#scope-a-site-theme]

在 `nav.group` 中设置 `presentation: { theme: "product", toc: false }`，可以为分组内的文档选择命名主题并隐藏页面上的目录。文档出现在多个侧栏分组时，无论读者如何进入该路由，都由第一个位置继承展示设置。文档可以在自己的 `presentation` 中覆盖侧栏或目录设置，语义大纲仍可由读者和工具读取。

把 `Header` 或 `Outline` 等区域设为 `null`，可在当前作用域隐藏它。传入组件并渲染其子节点，可以包裹继承的区域。

在 `content/pages/guide/_theme.tsx` 中导出当前渲染框架的 `defineTheme`，即可为整个目录设置主题。构建时依次应用全局主题、从外到内的目录主题、所选的命名主题，以及与文档同名的主题。例如 `guide/setup.md` 可以用 `guide/setup.theme.tsx` 覆盖页内目录操作或整个 `Layout`。同一个主题可提供布局、插槽、内容渲染器、令牌和 CSS。

在 `_meta.json` 或 `_meta.ts` 中使用 `defaults: { theme: "product" }`，或在文档 frontmatter 中使用 `theme: product`。Site 会从当前目录向上查找最近的 `product.theme.tsx`。文档显式选择的主题优先于同名主题文件。将文档的 `theme` 设为 `null` 会保留全局和目录主题，并跳过命名主题和同名主题。当一个项目支持两个渲染框架时，使用 `_theme.solid.tsx`、`_theme.react.tsx` 或对应的 `product.theme.solid.tsx` 和 `product.theme.react.tsx`。Site 优先选择与当前渲染框架匹配的文件，通用文件适合共享令牌等不依赖 JSX 的配置。用 `_meta` 配置导航分组，在主题中用框架组件修改各个阅读区。布局或插槽可以调用 `dimensionControls?.("sidebar", "packageManager")` 放置指定维度的控件。调用 `dimensionControls?.("navigation.filters")` 可一起渲染当前可用的控件。

把页面主题配套放在所属源文件旁。多个文档文件同名时，请为它们使用不同文件名。Site 会报告 `content/pages` 下没有归属也未被引用的主题配套。

## 页面操作

用 `article.actions` 插槽把操作放在标题下方。页面即使通过 `presentation: { toc: false }` 隐藏页内目录，正文里的操作仍然可用。

从 `@docs-sdk-dev/solid/page-actions` 或 `@docs-sdk-dev/react/page-actions` 导入 `PageActions`，即可将操作放进自定义的导航、正文或页脚区域。传入所在区域的 `document`、`locale`、`labels`、`visibility` 和 `options`。Solid 与 React 都支持 `markdown` 和 `edit` 回调，以及 `markdown`、`edit` 和 `back-to-top` 操作。
