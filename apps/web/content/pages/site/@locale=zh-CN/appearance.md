---
description: "设置强调色、添加样式表，或组合原生主题。"
---

# 自定义阅读体验

Islands 默认使用 `slate`，官网用 `palette: "green"`。也可以选择 `blue`、`indigo`、`violet`、`amber`、`rose` 或 `teal`。用六位十六进制 `accent` 设置品牌色，`neutral` 控制底色。明暗模式独立派生，`tokens.colors.accent` 可逐项覆盖。警告、危险和成功状态沿用各自的颜色。

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    theme: {
      accent: "#4758ae",
      neutral: "#64748b",
      density: "compact",
      tokens: {
        typography: { bodySize: "16px" },
        layout: { contentWidth: "680px", sidebarWidth: "300px", columnGap: "8px" },
        shape: { panelRadius: "12px" },
        motion: { duration: "120ms" },
      },
    },
  },
})
```

## 预览与导出主题 [#preview-and-export-a-theme]

运行 `docs dev --workbench`。在 **Theme** 中切换色板会清除自定义品牌色。检查明暗模式下的链接和焦点，在 **Config** 中调整页头和栏目方向。

**Defaults** 清除编辑器管理的设置，**Reset** 恢复磁盘配置，**Save** 保存更改。**Export** 下载包含字面量设置与令牌的 `docs.config.ts`。导航视图、模块和动态表达式留在原项目中。

要复用一组令牌，可以用 `defineTokens` 导出预设。要调整页面结构，从宿主的 Solid 或 React 主题入口调用 `defineTheme`。Site 默认使用 Solid 2。自 0.5.0 起，可将 `site.renderer` 设为 `"react"`，再使用 React 主题入口。自定义主题可以提供渲染器并替换布局，同时继续使用同一份清单、导航数据、搜索和 Markdown 输出。预设与完整主题的定义见[配置声明](/zh-CN/reference/api/site-config/)。

如果应用已有页面框架，可使用对应的[原生适配器](/zh-CN/framework/hosts/)。要提供外观切换控件，从 `@docs-sdk-dev/solid/appearance` 或 `@docs-sdk-dev/react/client` 导入 `ThemeSwitcher`。读者选择浅色或深色前，控件会跟随系统设置，并与 Site 共用保存的偏好。从适配器的 `/theme` 入口导入 `appearanceScript`，将其作为内联脚本放在文档头部的样式表之前。脚本会在首次绘制前应用已保存的选择。如果 React 宿主会在 `html` 根元素上执行 hydration，请在该元素上设置 `suppressHydrationWarning`，因为脚本可能会更新主题属性。

在 React 和 Next.js 中，`DocsPage` 会写入所传主题的 `tokens`，因此更换主题即可改变页面颜色，无需修改布局。将宿主设置作为 `themeConfig` 传入，可让它们优先于主题令牌。

## 配置文档动效 [#configure-document-motion]

Islands 默认开启滑动高亮。切换 Dimension 时只有变化的局部内容会过渡，切换包管理器时只动安装命令。Site 遵循系统的「减少动态效果」设置。

```yaml
presentation:
  motion:
    on: [context]
    sections: [install]
    content: [code, prose]
```

用 `context` 缩小默认范围；用 `template-navigation` 开启同模板页面之间的动效，或用 `preview-update` 开启开发预览更新动效。页面策略覆盖模板和 Site 默认值。`site.motion: false` 关闭站点默认反馈；`presentation.motion: false` 只关闭当前文章的动效。需要对插入内容播放动效时，保留稳定的章节 ID。

## 配置 Islands 布局

Solid Site 默认使用 Islands，布局通过 `site.theme.chrome` 配置。桌面端的 `header` 可以设为 `"sidebar"`、`"top"` 或 `"hidden"`。使用全宽 Header 时，栏目固定横排。Header 位于侧栏时，用 `sections` 选择 `"horizontal"` 或 `"vertical"`。

`footer` 配置桌面端页脚，`mobileFooter` 配置移动端页脚。两者都支持 `"fixed"`、`"scroll"` 和 `"hidden"`。Islands 默认隐藏页脚。滚动模式下，读者读到正文最底部后继续滚动，页脚才进入视野。启用 Islands 页脚后，可用 `footerAgentResources: "on"` 显示包含 `llms.txt` 与 `manifest.json` 的 Agent 资源入口。

用 `headingAnchors: "off"` 隐藏小节标题的永久链接，用 `openAsMarkdown: "off"` 隐藏目录中的 Markdown 操作。`scrollToTop` 支持 `"auto"`（滚动后显示）、`"on"`（常驻）和 `"off"`（隐藏）。

使用 `titleNavigation: "off"` 或 `bottomNavigation: "off"` 分别隐藏标题旁或正文末尾的上一页和下一页导航。设置 `selectorStyle: "group"` 可将侧栏和移动菜单里纵向排列的维度选择器连为一组，默认值为 `"separate"`。

Islands 的外观入口默认为 `appearance: "auto"`。桌面和手机分别判断，页脚常驻时，选择器放在页脚里。页脚隐藏或滚动后才显示时，选择器放在桌面目录栏底部，没有右栏时放在正文末尾，手机上则放进导航菜单。也可显式选择 `"outline"`、`"footer"`、`"header"`、`"sidebar"` 或 `"hidden"`。如需将选择器放入滚动页脚，请显式选择 `"footer"`。

在 `chrome` 中设为 `search: "off"` 可以关闭站点搜索。用 `searchFilterPlacement` 将内置筛选器放在筛选栏的逻辑起始端（`"start"`）或末端（`"end"`）。产品、栏目和标签默认放在起始端，语言默认放在末端。例如，`searchFilterPlacement: { locale: "start" }` 会把语言放到起始端。如果站点使用自定义语言维度 ID，用该 ID 代替 `locale`。

移动端目录默认常驻在独立的岛里。设置 `mobileOutline: "header"` 后，读者往下滚动时，目录控件会收进页头。

本地用 `docs dev --workbench` 启动后，可以从页面底角打开 DevTools。主题和布局改动会立即预览，点 **Save** 后才写入配置文件。将 `site.theme.preset` 设为 `"uisdk"` 可使用 UI SDK 预设。

## 本地化站点界面

默认主题内置英语、法语和简体中文。声明站点语言并编写对应的文档版本后，搜索、导航和控件的无障碍名称都会使用当前页面的语言。

```json title="site/labels/zh-CN.json"
{ "searchDocs": "搜索使用手册" }
```

构建会自动发现 `site/labels/<locale>.json`。已启用的 Extension 可用 `themeLabels: [{ locale: "de", labels: { searchDocs: "Dokumentation durchsuchen" } }]` 提供语言包。对于同一语言，文件覆盖 Extension，程序化配置 `site.labels` 覆盖文件。两个 Extension 提供同一文案键时，构建会报告冲突及双方来源。`fr-CA` 的文案优先于 `fr`。缺少的文案使用内置语言包，最终回退到英语。

覆盖必须使用已有文案键、非空文本和该文案要求的占位符。用 [Web 文案 API](/zh-CN/reference/api/web-labels/) 的 `resolveThemeLabels` 可以查看每条文案实际来自哪里。文档标题在相应的文档版本中翻译，导航分组标题在目录元数据中翻译。

## 替换布局区域

设计仍沿用主题的其余布局时，只覆盖具名区域。若宿主管理正文、导航、目录和工具的整体布局，可以替换整个布局。保留发布物中的可分享链接，并确保交互控件尚未加载时仍能阅读正文。滚动容器和正文锚点见[构建文档布局](/zh-CN/framework/custom-layout/)。

要定制已安装的主题，在 `site/theme.tsx` 中导入它，再将它传给当前渲染器的 `defineTheme` 的 `extends`。要直接使用主题包，在 `docs.config.ts` 中设置 `site.theme.module`。每个项目选择一个主题入口。

## 按目录和文档定制主题

目录默认值、命名主题和文档覆盖见 [Site 作用域布局](/zh-CN/framework/custom-layout/#scope-a-site-theme)。

## 启用 Site 插件

此约定自 0.4.0 起可用。已安装版本支持的入口见[兼容性参考](/zh-CN/reference/compatibility/)。

运行 `docs add image-zoom` 预览启用文件，然后用 `docs add image-zoom --apply <review>` 应用返回的审查凭据，再按原方式构建。Site 注册表还提供 `page-actions`、`twoslash` 和 `ask-ai`。启用 Ask AI 前请检查端点。

也可以自行编写启用文件。下面的示例启用页面操作及其样式和浏览器交互。

```ts title="content/extensions/page-actions.extension.ts"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
export default defineExtension({
  id: "project/page-actions",
  version: "1.0.0",
  siteThemes: [
    {
      id: "page-actions",
      server: "@docs-sdk-dev/site/plugins/page-actions",
      package: true,
      export: "pageActions",
      factory: {
        options: { url: "https://docs.example.com", targets: ["copy", "chatgpt", "claude"] },
      },
    },
  ],
})
```

Site 通过项目资源声明读取 Extension 贡献。删除启用文件即可停用主题层。基础主题由 `site/theme.tsx` 或主题包提供。按 `defineThemePlugin` 声明的依赖顺序组合主题层。可用 `client` 指定导出 `mountTheme(root, signal)` 的项目相对模块，样式通过普通 import 引入。页面渲染出 `data-docs-plugin="<id>"` 时，Site 才加载客户端模块。读者导航离开时，用传入的信号清理监听器。Framework 宿主可以通过各自的主题入口组合相同的区域。

## 添加页面操作

需要让读者复制页面 Markdown 或在助手中打开页面时，可以在 `site/theme.tsx` 中将 `pageActionsTheme` 组合进项目主题，并导入其样式表。默认主题需要显式启用此功能。

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/page-actions.css"

export default defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.org" }) })
```

页面标题下会显示 **Copy page**、**Open in ChatGPT** 和 **Open in Claude**。在默认 Site 主题中，设置 `placement: "outline"` 可将它们放到桌面端页内目录下方，与已有操作一起显示。复制功能会复制已发布的 Markdown，只有在启用 JavaScript 时才显示。助手链接会请对应的助手从 `url` 读取 Markdown，这个地址与 `site.url` 相同。省略 `url` 时只提供复制操作。通过 `targets` 选择操作并排序，例如 `["copy", "claude"]`。用 `labels` 配置各语言的操作名称，用 `prompt` 改写发给助手的开场请求。带有访问规则的页面会隐藏这些操作，避免把地址发给助手。页面操作可以保留软导航。React 和 Next 宿主使用 [React 插件](#use-the-plugins-in-react-and-next)。

## 添加公告横幅

默认主题中，组合 `bannerTheme` 可在每个页面的顶栏上方显示公告：

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { bannerTheme } from "@docs-sdk-dev/solid/banner"
import "@docs-sdk-dev/solid/banner.css"

export default defineTheme({
  extends: bannerTheme({
    id: "v2-launch",
    message: { en: "Version 2 is out.", fr: "La version 2 est disponible." },
    link: { href: "/guide/upgrade/", text: { en: "Upgrade", fr: "Mettre à jour" } },
  }),
})
```

读者关闭公告后，这台设备上会一直隐藏它，直到 `id` 变化。请为每条新公告分配新的 ID。必须常驻的公告可设置 `dismissible: false`，紧急公告可设置 `tone: "warning"`。公告和链接文字可以统一配置，也可以按语言分别配置。禁用 JavaScript 时，公告仍会显示，但没有关闭按钮。横幅可保留软导航。

## 允许读者放大图片

组合 `imageZoomTheme`，可以让读者在对话框中放大正文图片：

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { imageZoomTheme } from "@docs-sdk-dev/solid/image-zoom"
import "@docs-sdk-dev/solid/image-zoom.css"

export default defineTheme({ extends: imageZoomTheme() })
```

点击图片或按 Enter、空格可打开，按 Escape、点击或使用关闭按钮均可关闭。关闭后焦点会回到图片。图片的替代文本用于标记控件和对话框，请为每张图编写替代文本。链接中的图片保留链接行为。禁用 JavaScript 时，图片保持原样。

## 展示已验证的示例

`docs verify-examples` 记录验证结果后，`verifiedExamplesTheme` 会在通过的示例后显示徽标，列出通过的检查及运行时的确切软件版本：

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { verifiedExamplesTheme } from "@docs-sdk-dev/solid/verified-examples"
import "@docs-sdk-dev/solid/verified-examples.css"

export default defineTheme({ extends: verifiedExamplesTheme() })
```

如果一个示例有多个变体，例如每种框架各一个，所有变体都通过才算通过。默认只展示通过的示例。设置 `show: ["passed", "failed", "stale"]` 还可以标记失败的检查，以及在示例或其环境变更前运行的检查，方便读者辨识过期结果。徽标读取已记录的验证事实，改动使记录过期时，默认会隐藏徽标。

插件选项以及如何根据检查记录解析徽标状态，见[已验证示例 API](/zh-CN/reference/api/solid-verified-examples/)。

## 使用 AI 回答问题 [#answer-questions-with-ai]

`askAiTheme` 会在每个页面的角落添加一个 Ask AI 按钮。读者点击后，可以在对话框中提问。为插件指定负责回答的端点：

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { askAiTheme } from "@docs-sdk-dev/solid/ask-ai"
import "@docs-sdk-dev/solid/ask-ai.css"

export default defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })
```

模型和 API 密钥由应用管理。用 `@docs-sdk-dev/reader/ask` 的 `createAskHandler` 实现端点，传入已打开的发布物及生成回答的函数。收到问题后，处理器用发布物的搜索索引查找最相关的章节，把这些章节的 Markdown 传给该函数，再返回回答和章节链接。以下处理器通过 Anthropic SDK 调用 Claude：

```ts title="ask.ts"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import Anthropic from "@anthropic-ai/sdk"
import { openDocs } from "@docs-sdk-dev/reader"
import { createAskHandler } from "@docs-sdk-dev/reader/ask"

export async function openAskHandler(directory: string, inventoryRevision: string) {
  const docs = await openDocs({
    revision: inventoryRevision,
    host: {
      readBytes: (path) => readFile(join(directory, path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    },
  })
  const client = new Anthropic()
  return createAskHandler({
    docs,
    async answer({ question, sources, signal }) {
      const pages = sources
        .map(
          (source) =>
            `<page title="${source.title}" route="${source.route}">\n${source.markdown}\n</page>`,
        )
        .join("\n\n")
      const response = await client.beta.messages.create(
        {
          model: "claude-opus-5-5",
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system:
            "Answer questions about this product's documentation in plain text. Use only the pages provided. " +
            "When they don't answer the question, say so.",
          messages: [{ role: "user", content: `${pages}\n\nQuestion: ${question}` }],
        },
        { signal },
      )
      if (response.stop_reason === "refusal") return "I can't answer that question."
      return response.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("")
    },
  })
}
```

处理器接受 `POST` 请求，适用于支持标准 `Request` 和 `Response` 对象的服务，例如 Next.js 路由处理器或 Hono。返回的引用只包含章节链接，不包含章节正文。处理器只读取发布物中的公开章节，访问规则保护的内容不会发给模型。读者在对话框提交问题时，页面语言等阅读上下文也会随请求发送，搜索据此筛选章节。`limit` 控制传给回答函数的章节数，默认是 5。`maxQuestionLength` 限制问题长度，默认是 500 个字符。回答以纯文本呈现。需要启用 JavaScript 才会显示按钮。

完整选项见 [Ask AI 插件 API](/zh-CN/reference/api/solid-ask-ai/)和[问答处理器 API](/zh-CN/reference/api/reader-ask/)。

## 在代码块中显示类型 [#show-types-in-code-blocks]

TwoSlash 是代码标注 Extension，不需要替换主题，也不用在 `site/theme.tsx` 导入样式。先运行 `docs add twoslash` 审查激活文件，再运行 `docs add twoslash --apply <review>` 写入 `content/extensions/twoslash.extension.ts`。项目需要安装 `@docs-sdk-dev/typescript`。 如果之前用的是 `twoslashTheme()`，启用 Extension 后移除旧的主题配置和专用样式导入，不要同时启用两种入口。

在需要显示类型的 TypeScript 或 JavaScript 代码块的围栏上加上 `twoslash`：

````md
```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

const config = defineConfig({ site: { title: "Acme" } })
//    ^?
```
````

本站启用了这个插件，因此同一个代码块在这里会显示类型。把指针移到 `defineConfig` 或 `site` 上试试：

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

const config = defineConfig({ site: { title: "Acme" } })
//    ^?
```

[Twoslash](https://twoslash.netlify.app/) 在构建时检查每个标记的代码块，页面不需要附带编译器。`// ^?` 注释会在所在行下方显示插入符所指标识符的类型。`// ---cut---` 会隐藏其上方的准备代码，`// @errors: 2322` 会显示示例有意产生的错误。如果代码块出现未声明的错误，构建会以 `DOCS_TWOSLASH` 失败，因此这些示例始终能通过类型检查。代码块从项目的 `node_modules` 导入包；安装了 `@types/node` 时，还能使用 Node 的类型。构建在其他目录运行时，请设置 `root`；所有代码块共用的编译选项用 `compilerOptions` 设置。发布的 Markdown 会保留代码块的原文，复制时只复制读者看到的代码，不包含类型。

键盘用户也能查看类型。按 Tab 会移到代码块中第一个带类型的标识符，方向键、Home 和 End 在标识符之间移动；获得焦点的标识符会显示类型，按 Escape 隐藏。站点显示行号时，代码块会保留行号；代码行下方显示类型或错误的行，行号栏留空。

React 和 Next 宿主从发布产物读取类型，因此不需要主题插件。把注解器传给 `buildPublication` 和 `buildNext`，Next 就能在服务端不运行 TypeScript 的情况下显示类型；`devNext` 接受同样的选项：

```ts
import { buildNext, buildPublication } from "@docs-sdk-dev/next/build"
import { createTwoslashAnnotator } from "@docs-sdk-dev/typescript/twoslash"

const output = ".docs-sdk/next-publication.json"
const options = { annotateCode: createTwoslashAnnotator() }
await buildPublication(process.cwd(), output, options)
await buildNext(process.argv.slice(2), ".next", output, options)
```

在根布局中导入 `@docs-sdk-dev/react/twoslash.css`，为类型和提示框添加样式。

所有选项见 [TwoSlash 扩展选项](/reference/api/site-plugin-twoslash/)。

## 手绘风格 [#draw-the-site-by-hand]

`sketchTheme` 把 Islands 布局重画成纸上的墨线：浅色模式是棉纸，深色模式是暖炭灰。标题使用内置的 Caveat 字体，面板、代码块和表格带有不规则的墨线描边，二级标题、行内代码和当前页面用荧光笔标出。在 `site/theme.tsx` 中组合它并导入样式表：

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { sketchTheme } from "@docs-sdk-dev/solid/sketch"
import "@docs-sdk-dev/solid/sketch.css"

export default defineTheme({ extends: sketchTheme() })
```

主题自带颜色和字体 token，即 `sketchTokens`。内容组件、菜单、搜索对话框、目录、[Islands 首页布局](/zh-CN/site/authoring/#customize-the-islands-homepage)和 Markdown `layout: home` 首页都使用同样的风格。正文保留默认字体。Caveat 只覆盖拉丁字母，中文标题使用系统里的楷体。

导航条目的 `icon` 如果是主题内置的手绘图标名，就显示对应的图标：`arrow`、`book`、`bulb`、`check`、`chevron`、`close`、`code`、`copy`、`cube`、`danger`、`external`、`folder`、`gear`、`github`、`home`、`important`、`link`、`monitor`、`moon`、`note`、`pen`、`rocket`、`search`、`sparkle`、`star`、`sun`、`tip` 和 `warning`。其他名称不显示图标。用 `icons` 添加新名称或替换已有图标，每项返回一个 24 单位、使用 `currentColor` 着色的图形：

```tsx title="site/theme.tsx（片段）"
sketchTheme({
  icons: {
    terminal: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 6l6 6-6 6v-2l4-4-4-4zm8 10h8v2h-8z" />
      </svg>
    ),
  },
})
```

`SketchIcon` 可以在你自己的组件中渲染内置图标，例如 `<SketchIcon name="rocket" />`。React 和 Next 宿主从 `@docs-sdk-dev/react/sketch` 导入同一个主题，用法同 [React 插件](#use-the-plugins-in-react-and-next)。

## 在 React 和 Next 中使用插件 [#use-the-plugins-in-react-and-next]

在 `pageActionsTheme()` 中设置 `placement: "outline"`，可将启用的操作移到桌面端页内目录。宿主的公开 Markdown 路径与默认 Next 端点不同时，通过 `markdown` 提供对应路径。

React 和 Next 宿主从 `@docs-sdk-dev/react` 导入公告横幅、页面操作、图片放大和 Ask AI 插件。它们的选项与 Solid 插件相同，渲染相同的标记，并共用样式表。用 `composeThemes` 组合插件，把主题传给 `DocsPage`，再在根布局中导入各插件的样式表：

```tsx title="lib/docs-page.tsx"
import { composeThemes, defineTheme } from "@docs-sdk-dev/react/server"
import { askAiTheme } from "@docs-sdk-dev/react/ask-ai"
import { bannerTheme } from "@docs-sdk-dev/react/banner"
import { imageZoomTheme } from "@docs-sdk-dev/react/image-zoom"
import { pageActionsTheme } from "@docs-sdk-dev/react/page-actions"

export const theme = defineTheme({
  extends: composeThemes(
    bannerTheme({ id: "v2-launch", message: "第 2 版已发布。" }),
    pageActionsTheme({ url: "https://docs.example.org" }),
    imageZoomTheme(),
    askAiTheme({ endpoint: "/api/ask" }),
  ),
})
```

```tsx title="app/layout.tsx"
import "@docs-sdk-dev/react/banner.css"
import "@docs-sdk-dev/react/page-actions.css"
import "@docs-sdk-dev/react/image-zoom.css"
import "@docs-sdk-dev/react/ask-ai.css"
```

复制页面会读取宿主在 `/api/markdown/<route>` 提供的 Markdown，Next 起步项目的路由处理器已提供这个地址。如果宿主在其他地址提供 Markdown，将 `markdown` 设为从路由到 URL 的函数。Next 通过 `basePath` 提供站点时，为 `askAiTheme` 设置 `base`，让回答中的链接保留该路径。在路由处理器中用 `createAskHandler` 提供问答端点。

要在 React 或 Next 站点中使用手绘风格，从 `@docs-sdk-dev/react/sketch` 组合 `sketchTheme()`，并在根布局导入 `@docs-sdk-dev/react/sketch.css`。Next 的布局自己输出颜色 token，所以还要在那里传入主题的 token，否则只有描边，没有纸张颜色：

```tsx title="app/layout.tsx（片段）"
import "@docs-sdk-dev/react/sketch.css"
import { sketchTokens } from "@docs-sdk-dev/react/sketch"

// 在 <head> 中：
;<style>{themeTokenStyles(resolveTheme({}, sketchTokens))}</style>
```

`@docs-sdk-dev/react/verified-examples` 中的 `verifiedExamplesTheme` 显示与 Site 相同的徽标，样式来自 `@docs-sdk-dev/react/verified-examples.css`。发布结果携带 `docs verify-examples` 记录的检查，因此 React 页面无需读取语义索引，就能在每个示例后显示徽标。

## 组合插件

用 `composeThemes` 组合多个插件。两个插件扩展同一区域时，后面的插件包裹前面的插件，渲染器会合并：

```tsx
import { composeThemes } from "@docs-sdk-dev/solid/theme"
import { bannerTheme } from "@docs-sdk-dev/solid/banner"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/banner.css"
import "@docs-sdk-dev/solid/page-actions.css"

export default composeThemes(
  bannerTheme({ id: "v2-launch", message: "Version 2 is out." }),
  pageActionsTheme({ url: "https://docs.example.org" }),
)
```

标记为 `staticRegion` 的插件区域在每个页面添加相同的标记，并保留软导航。其他对顶栏、侧栏、目录、页脚或分页区域的覆盖会使页面完整加载。
