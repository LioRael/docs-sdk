---
translatedFrom: "e9dc5e976bdf1c904d25df322140d9e36fe538848ebda24c9ef72da88e615ac9"
description: "通过来源集合、显式集合、共享模板和视图组合内容，并保留文档标识。"
---

# 组合集合、模板和视图

先确定需要的输出，再选择资源形式。已有完整页面的目录可以直接发布。数据目录可以只提供记录，无需每条记录都对应文章。API 目录可以给同类记录使用共享结构，再用视图供读者浏览。

```ts title="content/catalog/catalog.collection.ts"
import { defineCollection, defineSource, defineTemplate } from "@docs-sdk-dev/core/authoring"

const source = defineSource({
  discover: ({ glob }) => glob("content/catalog/notes/*.txt").map((path) => ({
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

使用 `defineView({ from: collection, where, sortBy })` 筛选或排序同一批数据。视图也能组合显式的文档引用。同一份文档出现在两个菜单时，继续使用其规范标识和路由。位置编排参阅[站点导航指南](/zh-CN/site/navigation/)。

继承的模板可通过 `extendTemplate` 新增或重排章节。多份文档共享同一套说明时，可引用共同的说明来源。对生成的页面运行 `docs explain` 定位各项来源，发布前再用 `docs impact` 核对下游产物。
