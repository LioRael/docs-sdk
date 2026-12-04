---
translatedFrom: "94a87cd85063a0a41c8a54e4fa8ab41946d17657fdc42d3c5f8c97d4dfe6f95b"
description: "了解文档从源文件到发布章节的过程。"
---

# 核心概念

`content/guide/install.md` 会生成一份文档，作用域为 `guide`，ID 为 `install`，默认地址是 `/guide/install/`。修改一级标题会改变页面显示的标题，文档标识保持不变。

标题把页面划分成可以直接链接的章节。一次构建会发布供浏览器使用的 HTML、供工具使用的 Markdown，以及记录各项产物位置的清单。回答与语言或软件版本有关的问题时，要读取对应的文档版本。

需要第二页时，先添加一个 Markdown 文件。当数据源提供了大量相关记录时，可以用集合组织它们。如果这些记录还要生成结构一致的章节，再添加模板。具体做法见[从记录生成文档](/zh-CN/framework/generation/)。
