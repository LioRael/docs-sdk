---
description: "通过来源集合、显式集合、共享模板和视图组合内容，并保留文档标识。"
---

# 组合集合、模板和视图

先确定需要的输出，再选择资源形式。已有完整页面的目录可以直接发布。数据目录可以只提供记录，无需每条记录都对应文章。API 目录可以给同类记录使用共享结构，再用视图供读者浏览。

```ts title="content/catalog/catalog.collection.ts"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"

const source = defineSource({
  discover: ({ glob }) =>
    glob("content/catalog/notes/*.txt").map((path) => ({
      id: path.slice(path.lastIndexOf("/") + 1, -4),
      source: path,
    })),
  extract: async (record, { read }) => ({
    text: (await read(record.source)).text,
  }),
})

const template = defineTemplate<{ text: string }>({
  id: "catalog-notes",
  source: "content/catalog/catalog.collection.ts",
  sections: {
    notes: { title: "Notes", content: ({ data }) => data.text },
  },
})

export default defineCollection({ from: source, template })
```

在选定目录加入 `retention.txt` 等文件，构建后在清单中查找生成的 ID。如果其他页面会链接到这些内容，把记录 ID 和章节 ID `notes` 当作文档公开接口来维护。

## 选择集合的形式 [#choose-a-collection-form]

来源驱动的集合接收一个来源或一组兼容的来源。用 `where` 选择记录，用 `sortBy` 排序。没有模板时，原生文档记录保留自己的正文，只含事实的记录也可以保留为目录。有模板时，每条符合条件的记录为共享结构提供数据。

显式集合为生产端已拥有的条目提供 `load` 和 `template`。为每个条目提供稳定的标识、出处及标题。如果几个集合需要复用同一次捕获和提取的记录，可以用来源驱动的形式。

## 编排结果 [#place-the-results]

使用 `defineSourceView({ from: collection, where, sortBy })` 筛选或排序同一批数据。用普通文档的 Include 组合已有文档正文。同一份文档出现在两个菜单时，继续使用其规范标识和路由。位置编排参阅[站点导航指南](/zh-CN/site/navigation/)。

继承的模板可通过 `extendTemplate` 新增或重排章节。多份文档共享同一套说明时，可引用共同的说明来源。对生成的页面运行 `docs explain` 定位各项来源，发布前再用 `docs impact` 核对下游产物。

## 渲染前关联来源记录 [#enrich-source]

以下辅助函数自 0.4.0 起可用。使用前请核对已安装的编写和预设入口。[软件包兼容性](/zh-CN/reference/compatibility/)

目录条目需要另一个 Source 所有的数据时，使用 `enrichSource`。关联会保留主记录的身份，并把匹配记录的溯源带入结果。例如，为产品加入记录 ID 与维度均匹配的 Markdown 备注：

```ts
import { files } from "@docs-sdk-dev/core/authoring"
import { enrichSource, type SourceInstance } from "@docs-sdk-dev/core/sources"

export function documentProducts(products: SourceInstance<{ sku: string }>) {
  return enrichSource(products, {
    as: "guide",
    from: files("notes/*.md"),
    required: true,
  })
}
```

这里的 `products` 是已有的数据记录 Source。两边使用不同 ID 时，提供 `key` 和 `foreignKey`。默认只允许一条匹配。`many: true` 返回数组，无匹配时返回空数组。`required: true` 会拒绝缺少匹配的记录。若也要拒绝没有被使用的次级记录，设置 `unmatched: "error"`。`as` 字段必须空闲，且版本维度必须完全一致。

## 重新计算生成小节 [#derive-a-section]

当模板各小节依赖不同输入时，在 Template 中使用 `defineDerivedSection`。例如，从 `@docs-sdk-dev/core/authoring` 导入后，可传入 `defineDerivedSection<{ sample: string }, string>({ id: "example", inputs: ({ data }) => data.sample, generate: (sample) => ({ markdown: sample }) })`。将生成器需要的所有输入声明在 `inputs` 中，并保持小节 ID 稳定。所选输入和依赖不变时，增量编译可以复用产物。确保生成器结果可复现，并用 `docs impact` 检查依赖产物。

## 使用 Markdown 预设 [#markdown-presets]

从 `@docs-sdk-dev/core/presets` 导入 `documentation`、`knowledgeBase` 或 `changelog`，添加到项目的 `presets`。它们使用 post 模板，把一个 Markdown glob 转成 Collection，默认作用域依次为 `guide`、`knowledge` 和 `releases`。用 `scope` 修改 Collection ID 与作用域，用 `exclude` 排除路径。例如，`presets: [changelog({ pattern: "content/releases/*.md", scope: "updates" })]` 会把匹配的发布说明放入 updates Collection。记录需要其他生成小节时，显式定义 Collection 与 Template。
