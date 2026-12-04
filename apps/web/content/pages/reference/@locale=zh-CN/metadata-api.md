---
description: "编写和提供 SEO 元数据、社交分享图和爬虫资源的共享契约。"
---

# 元数据 API

[元数据与社交预览](/zh-CN/site/metadata/)说明了文件约定和部署方式。

| 导出                               | 契约                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `defineMetadata(value, selector?)` | 为作用域、文档或一组维度声明默认值。                                                    |
| `MetadataInput`                    | 用于编写标题、描述、canonical、Open Graph、Twitter、robots、索引规则及 JSON-LD 的输入。 |
| `MetadataLayer`                    | 带选择器和来源的编写值。                                                                |
| `resolveMetadata(options)`         | 解析公开文档集的元数据，返回值、来源、诊断及可索引文档。                                |
| `ResolvedMetadata`                 | 首次 HTML 渲染所用的可序列化宿主契约。                                                  |
| `defineOgTemplate(definition)`     | 根据文档、属性和已捕获资源，声明具名且带版本的布局。                                    |
| `defineOgRenderer(definition)`     | 为已核验的尺寸声明带版本的 PNG 渲染器。                                                 |

## 读取并渲染自定义元数据 [#read-and-render-custom-metadata]

从 `manifest.documents` 的文档条目中读取经过验证的 `meta`。发布物含语义索引时，文档实体的 `data.meta` 提供相同的字段。用 [Reader](/zh-CN/sdk/reader/) 解析到所需版本后，再读取对应字段。

编写时，为 `frontmatter` 提供 Standard Schema，或者在 `metadataSchemas` 注册具名 schema 并用 `metadataSchema` 在目录或文档中选择。类型化页面的 `meta` 导出包含页面字段，包括 `showMetadata`。集合条目可以通过其 `meta` 属性提供自定义字段。宿主自行实现视图时，可以向 `Document.Metadata` 传入 `fields`，也可以从 `@docs-sdk-dev/web/document` 导入 `documentMetadataEntries(document, fields)`，为自定义标记选择值。模板通过 `meta` 读取已验证的字段。组合视图及扩展视图可以提供 `meta` 和 `showMetadata`。

## 解析展示元数据 [#resolve-presentation-metadata]

编写用导出位于 `@docs-sdk-dev/core`。纯解析器及其类型也可从 `@docs-sdk-dev/core/metadata` 导入。自定义 HTML 宿主可用 `@docs-sdk-dev/web/metadata` 的 `metadataHead` 或 `metadataHtml`。

```ts
import { defineMetadata } from "@docs-sdk-dev/core"

export default defineMetadata(
  {
    title: { template: "%s · Acme SDK" },
    twitter: { site: "@acme" },
  },
  { scope: "api", context: { product: "sdk", locale: "en" } },
)
```

标题字符串就是完整标题。标题对象可应用 `template`、提供 `default` 或设置 `absolute` 标题。覆盖 canonical 时，目标必须是同一发布物中已存在的公开路由。索引策略排除某份文档后，其路由仍可访问。生成图片的选项包括模板、渲染器、尺寸、属性、后备图片、模式和失败行为。

模板接收所选公开卡片文案、上下文，以及大小受限的一组已声明资源字节，输出框架无关的布局树。渲染器接收该树和取消信号，并返回 PNG 字节。面向私有请求视图的文档不会注册公开图片任务。
