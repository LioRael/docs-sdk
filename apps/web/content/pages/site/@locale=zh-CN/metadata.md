---
description: "一次配置 Docs Site、React 和 Next.js 共用的可抓取元数据和社交分享图。"
---

# 元数据和社交预览

每份公开文档的初始 HTML 都包含标题和描述。将 `site.url` 设置为部署地址，并包含挂载路径，即可生成绝对规范 URL、其他语言版本链接和站点地图。

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ site: { title: "Acme Docs", url: "https://acme.example/manual" } })
```

## 设置并展示自定义字段 [#set-and-display-custom-fields]

| 类型         | 示例                                         | 用途                                     |
| ------------ | -------------------------------------------- | ---------------------------------------- |
| 展示元数据   | `title`、`description`、`metadata.openGraph` | 页面标题、搜索摘要、HTML head 和社交预览 |
| 自定义元数据 | `author`、`difficulty`、`category`           | 模板、视图、扩展和结构化 Reader 查询     |
| 语义元数据   | 文档标识、维度、引用和派生关系               | 版本选择和语义查询                       |
| 系统元数据   | 修订、指纹、出处和审核状态                   | 发布物验证、诊断和审核                   |

通过 `showMetadata` 选择正文中展示的字段。Site、Solid、React 和 Next.js 的默认文档渲染器使用同一份选择。

```yaml
---
title: 恢复备份
author: 运维团队
difficulty: 中级
category: 灾难恢复
showMetadata: [author, difficulty]
---
```

这个示例展示作者和难度，分类仍可通过结构化 API 读取。自定义字段默认在正文中隐藏。用项目的 `frontmatter` Standard Schema 或具名 `metadataSchema` 验证字段并补充默认值。验证过的自定义字段以 `meta` 提供给模板、视图和扩展。自定义主题可以通过文档元数据原语显式挑选字段。如需在大纲旁显示这些字段，或添加相关链接和其他信息，请参阅[相关链接与页面信息](/site/presentation/)。

发布的 Markdown、LLM 文本和搜索正文来自文档内容，SEO 使用展示元数据。需要向读者解释修订或来源时，把信息写入页面，或在相应宿主中显式渲染。公开发布物的清单可以向消费者提供结构化字段，因此凭据和私有编辑数据应存放在受保护的来源中。

## 发布社交分享图

将 PNG 放在 `content/og.png`，可作为全站分享图。将 `installation.og.png` 放在 `installation.md` 旁，可作为该页面专用的分享图。支持 PNG、JPEG、WebP、AVIF 和 GIF。通过 Markdown 的 frontmatter 可以设置某一版本的标题、描述或图片。

```yaml
---
description: Install the Acme SDK on your workstation.
openGraph:
  image:
    url: ./installation.og.png
    alt: Acme SDK installation guide
---
```

图片也可以使用绝对 HTTP(S) URL，或者使用相对于站点的 URL 指向 `public/` 中的文件。相对路径引用的内容图片会复制到发布物中，并使用按内容寻址的路径。旧版的 `site.image` 仍可提供全局默认图。Twitter Card 默认继承 Open Graph 的标题、描述和图片，也可以用 `twitter` 单独覆盖。

## 为每篇文档生成分享图

在文档项目中安装可选的 Node 渲染器，并固定版本：

```sh
bun add --exact @takumi-rs/core@2.22.1
```

创建 `content/metadata.ts`，加入以下声明：

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata({
  title: { template: "%s · Acme Docs" },
  openGraph: { image: "auto" },
})
```

内置模板根据公开文档、分类和版本生成 1200 × 630 的 PNG。如果只需要一张全站通用卡片，保留 `content/og.png`，不必配置 `openGraph.image`。自动模式会在支持 SSR 的宿主上按需生成内置卡片；纯静态宿主有后备图时则直接使用。明确需要预生成逐页卡片时，设置 `mode: "static"`。设置 `openGraph.image: null` 会同时关闭页面的分享图和 Twitter Card 继承的图片。只想关闭 Twitter 图片时，设置 `twitter.image: null`。

需要指定标志、颜色、字体或渲染方式时，使用图片生成配置：

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata({
  openGraph: {
    image: {
      generate: "documentation",
      width: 1200,
      height: 630,
      props: { logo: "./logo.png", accent: "#315743", fonts: ["./brand.woff2"] },
      mode: "dynamic",
      failure: "error",
    },
  },
})
```

标志和字体路径相对于声明文件。需要内置后备字体支持中文、日文或韩文时，请安装相应的字体包。例如，`bun add --exact @fontsource-variable/noto-sans-tc@5.3.1` 可启用繁体中文后备字体。要控制排版或打包特定字形时，可以传入本地字体。

## 设置作用范围和索引规则

将 `metadata.ts` 放在 `content/pages/` 下的目录里，可为该目录提供默认值。放在 `@locale=zh-TW` 或 `@version=v2` 下，可限定在对应维度内。`installation.metadata.ts` 这类具名声明的设置只适用于相应文档。也可以在 `defineMetadata` 的第二个参数中指定作用域、文档或上下文。

要翻译某个元数据字段，可在匹配的目录中写字段覆盖，例如 `@locale=fr/installation.metadata.data.json`。覆盖层沿用 `installation.metadata.ts` 的作用域或文档选择器。若原值变化后需要复核翻译，可用 `from` 固定原字段的值。

解析器先应用最宽作用域的默认值，再应用版本和文档的覆盖项。Open Graph、Twitter 和 robots 的嵌套字段逐项合并。数组会整体替换已有数组。将字段设为 `null` 会清除它继承的值。Markdown、MDX 和 JSON 可在 `metadata` 对象内声明字段。TypeScript 或 TSX 页面可导出 `const metadata`。作用范围相同时，本地声明优先于普通外部扩展提供的默认值。如果两个同样具体的声明为同一字段提供不同的值，检查器会指出两个文件。可显式指定优先级或收窄选择器解决冲突。

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata({
  indexing: {
    latestVersion: true,
    exclude: [{ scope: "drafts" }, { context: { product: "sandbox" } }],
  },
})
```

历史页面保留可访问的规范 URL，并带有 `noindex` 指令。只有公开、可索引的规范路由会进入站点地图和 hreflang 分组。请分别管理 `robots.txt` 抓取规则、索引决定和访问策略。如果没有提供 `public/robots.txt`，构建会自动生成该文件。部署在子路径时，应在源站根目录的 `/robots.txt` 中引用文档的站点地图。JSON-LD 使用文档标题、描述、路由和已发布的上级页面。可设置 `jsonLd: false` 关闭。

## 编写扩展

一个扩展包可以同时提供分享卡片布局和默认元数据层。例如，可将以下文件作为包的默认导出：

```ts title="extensions/acme-brand/index.ts"
import { defineMetadata, defineOgTemplate, type OgNode } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

const card = defineOgTemplate({
  id: "acme-card",
  revision: "1",
  render({ document, width, height }): OgNode {
    return {
      type: "container",
      style: {
        width,
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 22,
        padding: 72,
        backgroundColor: "#F2EDE2",
        color: "#263C31",
      },
      children: [
        { type: "text", text: document.siteName, style: { fontSize: 24 } },
        { type: "text", text: document.title, style: { fontSize: 58, lineClamp: 3 } },
      ],
    }
  },
})

export default defineExtension({
  id: "acme/brand",
  version: "1.0.0",
  ogTemplates: [card],
  metadata: [defineMetadata({ openGraph: { image: { generate: card.id } } })],
})
```

在项目的内容目录中启用本地扩展：

```ts title="content/extensions/brand.extension.ts"
export { default } from "../../extensions/acme-brand/index.js"
```

如果把同一个扩展发布并安装为 `@acme/docs-brand`，就在启用文件中导入这个包名。

项目自有的模板可定义在 `*.og-template.ts` 中，通过 `openGraph.image.generate` 选择其 ID。用 `defineOgRenderer` 注册的渲染器可以通过 `*.og-renderer.ts` 自动发现，也可以由扩展的 `ogRenderers` 提供。通过 `openGraph.image.renderer` 选择。渲染器返回 PNG 字节，接收已捕获的资源和取消信号。已发布的渲染行为变化时，应提供新的修订号。将其他本地图片的相对路径放入 `props.assets`，即可为自定义卡片捕获额外资源。内置渲染器使用从项目捕获的资源。

npm 启用方式和注册表见[扩展指南](/zh-CN/framework/extensions/)，共用的编写和集成契约见[元数据 API](/zh-CN/reference/metadata-api/)。

## 发布和验证

| 宿主                     | 元数据                                 | 图片                                                                           |
| ------------------------ | -------------------------------------- | ------------------------------------------------------------------------------ |
| Docs Site SSG            | 初始 HTML、站点地图、robots            | 可通过 CDN 提供的预构建静态文件                                                |
| Docs Site SSR 和混合部署 | 通过相同的解析流程生成初始 HTML        | 纯静态下使用共享图或预构建；Node 可按需运行 `"auto"` 和 `"dynamic"` 的内置任务 |
| React SSR 入门项目       | 共享的文档头部渲染器生成初始 HTML      | 预构建，或在 Node 中按需生成                                                   |
| Next.js Node             | 原生元数据、静态路由、请求时渲染和 ISR | 预构建，或在 Node 中按需生成                                                   |
| Edge 和静态托管          | 使用预构建发布物                       | 提供静态图片。Takumi 原生运行时需要 Node。                                     |

按需处理 HTML 请求时，会直接输出图片 URL，无需等待生成 PNG。访问公开的图片 URL 时才执行渲染，并使用发布白名单及按内容寻址的缓存。自定义模板和渲染器会在发布时准备就绪。需要身份验证的材料不会进入公开图片、站点地图和语言版本链接关系。

运行 `docs dev` 时，打开 **Inspect this page** 查看解析后的字段、编写来源、诊断信息和生成的 Open Graph 图片。预览会列出模板、渲染器、后备 URL 和上次构建的缓存结果。按需生成的图片响应带有 `X-Docs-OG-Cache` 头。构建完成后运行 `docs audit --site`，检查发布的 HTML、索引设置和站点地图收录情况。
