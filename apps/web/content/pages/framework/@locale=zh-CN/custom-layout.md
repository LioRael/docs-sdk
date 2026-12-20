---
description: "在应用中组合正文和导航。正文位于嵌套滚动区域中时，让目录跟踪当前标题。"
---

# 构建自定义文档布局

先在服务端解析文档，再把标题、正文和导航组合到现有应用布局中。要先接入运行时，请按照[宿主配置](/zh-CN/framework/hosts/)操作。每个文档入口都要保留普通链接，这样直接访问、浏览器后退和客户端水合前的点击都可用。

## 跟踪嵌套滚动面板中的页内目录 [#attach-an-outline]

如果读者滚动时当前标题没有变化，请检查滚动条属于哪个元素。嵌套面板会触发自己的滚动事件。正文跟随浏览器窗口滚动时，保留默认滚动根元素即可。

使用当前文档解析后的目录。目录视图声明了分组时，再渲染嵌套分组。用发布物中的锚点值生成链接。

即使页面本身静止，页内目录也要跟随正文所在的滚动区域更新。在 React 或 Next.js 的嵌套滚动面板中跟踪页内目录时，在服务端 `Document.Root` 启用 `trackOutline`，并在实际滚动的面板上加 `data-docs-scroll-root`。用已解析的锚点构建目录，再将它放进同一个文档根节点。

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

React 从 `@docs-sdk-dev/react/theme` 导入同一组 API。品牌、头部和导航插槽位于 Site 的持久布局中。组件在不同文档间渲染相同标记时，可用 `staticRegion` 标记。正文和目录插槽跟随当前文档。在默认 Solid Site 上，`header.dimensions` 和 `navigation.drawer` 也可以随所选文档更新，无需整页加载，因为它们已在局部更新的导航区域内渲染。默认 Site 支持在软导航时更新页面作用域的样式和令牌。更换持久布局内容或使用自定义布局时，可能需要整页加载。

Site 把当前可用的版本、偏好和语言控件放在 `navigation.filters` 中。将插槽设为 `null` 可以隐藏自动控件，通过 `dimensionControls?.("header", "framework")` 可以放置指定维度。令牌预设控制外观。Solid 站点可使用 `site.theme.skin: "fumadocs"` 选择 Fumadocs 外观。

默认 Site 主题用 `navigation.drawer` 在移动端导航菜单中放置链接和控件。例如，`"navigation.drawer": ({ dimensionControls }) => dimensionControls?.("drawer", "framework")` 会在菜单中加入框架控件。它与其他区域中的同名控件共享阅读选择。

Framework 宿主自行装配区域时，可以沿用相同的主题规则。从对应框架的 theme 入口导入 `DocsRegion`，传入合成后的 `theme`、当前区域的属性和默认子内容。用 `select={{ name: "Sidebar" }}` 选择区域，或用 `select={{ slot: "navigation.before" }}` 选择插槽。也可以用 `override` 传入独立的覆盖组件。用同一入口的 `DocsArticle` 可将正文插槽与标题、阅读控件、内容和分页组合起来，外层容器由宿主管理。

`DocsPage`、`DocsPanel`、`DocsEmbed` 和 `DocsDialog` 会按文档的 `rendererProfile` 将主题的 `renderers` 应用到已发布的 HTML。自行组装阅读界面时，可以直接向 `Document.Content` 传入 `theme`，并设置 `format="auto"` 读取编译结果。用 `renderDefault()` 包裹原元素可保留它的锚点。用 `renderIslandFallback()` 自定义交互示例的静态预览时，会保留客户端挂载点和原始子内容。缺少渲染计划的旧版发布物仍会显示已发布的 HTML。

使用 `site.theme.cssMode: "extend"` 可在默认皮肤之后加载 `site/style.css`。选择 `"replace-skin"` 时，该文件提供外观样式，并可使用生成的全局和作用域 CSS 令牌。如果样式表也自行提供所有令牌，使用 `"replace"`。两种替换模式都需要 `site/style.css`。

## 只使用自己的样式 [#use-your-own-styles]

需要开箱外观时保留 Islands。如果想完全自己设计，继续使用同一套文档组件，但不加载 SDK 的主题样式表。不需要另建一个 Headless 主题。

| 宿主                        | 如何不加载默认样式                                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Docs Site（Solid 或 React） | 在 `docs.config.ts` 里设定 `site.theme.cssMode: "none"`。可以在 `site/style.css` 写自己的样式，也可以不创建该文件。  |
| 独立 React 或 Solid         | 不导入对应的 `@docs-sdk-dev/react/styles.css` 或 `@docs-sdk-dev/solid/ui-sdk-layout.css`，改由宿主导入自己的样式表。 |
| Next.js App Router          | 从包裹文档路由的布局里移除 `@docs-sdk-dev/next/styles.css`。Next 使用同一套 React 文档组件。                         |

独立宿主如果不需要可选插件的样式表或生成的主题令牌 CSS，也不要导入这些文件。如果你安装的 React 或 Next.js 适配器提供 `DocsPage` 的 `themeConfig` 属性，请传入 `themeConfig={false}`，同时关闭页面生成的主题令牌。保留原来的路由加载器和[文档组件组合](/zh-CN/framework/hosts/#compose-a-document)。替换 CSS 不会改变发布物、锚点或交互控件的激活方式。你自己的组件或示例预览导入的样式不属于文档主题。

例如，保留布局，在 `Document.Root`（Site 布局里是 `regions.article()`）外加一个容器：

```html
<div class="product-guide">
  <!-- 在这里渲染 Document.Root 及其内容。 -->
</div>
```

然后在宿主样式表里只写需要的规则。如果用 Site，就放在 `site/style.css`：

```css
.product-guide {
  max-inline-size: 68ch;
  margin-inline: auto;
}

.product-guide [data-docs-callout] {
  border-inline-start: 0.25rem solid currentColor;
  padding: 0.75rem 1rem;
}

.product-guide [role="tab"]:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
```

找一页带提示框和标签页的文档验证：提示框只应用你的样式，键盘仍可切换标签并显示对应面板。如果还看得到默认外观，检查最近一层布局有没有导入主题样式表。如果只想自定义某个区域，其他地方仍用 Islands，给该区域的容器加 `data-docs-style-isolate` 即可，不必关闭整个宿主的样式。

## 排列阅读控件 [#order-reading-controls]

参见[阅读控件示例](/zh-CN/framework/theme-customization/#order-reading-controls)，了解如何调整顺序或在两处放置同一个控件。

## 为两个渲染器打包主题 [#package-a-theme]

参见[主题打包示例](/zh-CN/framework/theme-customization/#package-a-theme)，了解如何跨 Solid 和 React Site 共享主题，以及如何在本地扩展它。

## 设置 Site 主题的作用域 [#scope-a-site-theme]

在 `nav.group` 中设置 `presentation: { theme: "product", toc: false }`，可以为分组内的文档选择命名主题并隐藏页面上的目录。文档出现在多个侧栏分组时，无论读者如何进入该路由，都由第一个位置继承展示设置。文档可以在自己的 `presentation` 中覆盖侧栏或目录设置，语义大纲仍可由读者和工具读取。

把 `Header` 或 `Outline` 等区域设为 `null`，可在当前作用域隐藏它。传入组件并渲染其子节点，可以包裹继承的区域。

在 `content/pages/guide/_theme.tsx` 中导出当前渲染框架的 `defineTheme`，即可为整个目录设置主题。构建时依次应用全局主题、从外到内的目录主题、所选的命名主题，以及与文档同名的主题。例如 `guide/setup.md` 可以用 `guide/setup.theme.tsx` 覆盖页内目录操作或整个 `Layout`。同一个主题可提供布局、插槽、内容渲染器、令牌和 CSS。

在 `_meta.json` 或 `_meta.ts` 中使用 `defaults: { theme: "product" }`，或在文档 frontmatter 中使用 `theme: product`。Site 会从当前目录向上查找最近的 `product.theme.tsx`。文档显式选择的主题优先于同名主题文件。将文档的 `theme` 设为 `null` 会保留全局和目录主题，并跳过命名主题和同名主题。当一个项目支持两个渲染框架时，使用 `_theme.solid.tsx`、`_theme.react.tsx` 或对应的 `product.theme.solid.tsx` 和 `product.theme.react.tsx`。Site 优先选择与当前渲染框架匹配的文件，通用文件适合共享令牌等不依赖 JSX 的配置。用 `_meta` 配置导航分组，在主题中用框架组件修改各个阅读区。布局或插槽可以调用 `dimensionControls?.("sidebar", "packageManager")` 放置指定维度的控件。调用 `dimensionControls?.("navigation.filters")` 可一起渲染当前可用的控件。

把页面主题配套放在所属源文件旁。多个文档文件同名时，请为它们使用不同文件名。Site 会报告 `content/pages` 下没有归属也未被引用的主题配套。

## 页面操作

用 `article.actions` 插槽把操作放在标题下方。页面即使通过 `presentation: { toc: false }` 隐藏页内目录，正文里的操作仍然可用。

从 `@docs-sdk-dev/solid/page-actions` 或 `@docs-sdk-dev/react/page-actions` 导入 `PageActions`，即可将操作放进自定义的导航、正文或页脚区域。传入所在区域的 `document`、`locale`、`labels`、`visibility` 和 `options`。Solid 与 React 都支持 `markdown` 和 `edit` 回调，以及 `markdown`、`edit` 和 `back-to-top` 操作。
