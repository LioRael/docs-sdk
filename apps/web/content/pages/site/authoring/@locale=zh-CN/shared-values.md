---
description: "多篇 Markdown 文档共用同一个版本号。在共享 JSON 文件中统一保存版本，用同一个引用在多页显示，只改一处。"
---

# 用 value.json 在 Markdown 正文中共享值

多篇 Markdown 文档可以共用一个版本号，不必逐页复制。在 `content/value.json` 声明版本字段，在每篇 Markdown 正文里用 `{{version}}` 引用。

```json title="content/value.json"
{
  "version": "1.2.3",
  "registry": { "name": "npm" }
}
```

```markdown
从 {{registry#name}} 安装 {{version}} 版本。
```

改好 `version` 后重新构建，确认各页面都显示新版本。可能出现在公开文档中的 Value 不应包含凭据。

要按目录或页面覆盖共享字段，请参阅[编写文档](/zh-CN/site/authoring/#share-build-time-values)；要复用整段文字而不是一个字段，使用 [Include](/zh-CN/site/composition/#为复用文档传入-props)。
