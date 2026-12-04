---
description: "跨路由、上下文和发布修订版定位文档、章节与事实。"
---

# 文档标识与解析

文档 ID 标识读者想阅读的内容。路由指明浏览器从哪里打开某个版本。例如，英语和法语安装指南可以共用 `cli/install`，并各自拥有标题和路由。

语义 ID 包含实体类型和主题路径。例如，标题从「要求」改为「开始前」时，章节 `section:cli/install#requirements` 仍可保有同一个标识。需要在 URL 或显示名称变化后保持有效的引用，应使用 ID。

## 选择文档版本 [#select-an-edition]

上下文提供语言、软件版本等维度。Reader 根据请求比较可用的文档版本。请显式处理不可用和歧义结果。应用允许回退到默认语言时，应将回退告知读者，并为调用方保留原始请求。

修订版将读取内容固定到确切字节。组合某个发布物中的页面或记录答案出处时，使用产物清单的修订版。即便两次构建包含相同的文档 ID，其中的事实也可能不同。

页面可以在 frontmatter 中固定其描述的事实版本。填写实际选中的变体 ID 和所审阅修订域中的值。`fact` 跟踪事实与 schema，`provenance` 跟踪证据，`variant` 同时跟踪两者。`reference-current` 会核对选中的精确变体及修订域。

```yaml
references:
  - object: api:reference/getComponent
    pin:
      variant: api:reference/getComponent@version=v2
      domain: fact
      version: 1
      revision: "<实际选中变体的 factRevision>"
```

## 从文档入手 [#start-with-a-document]

普通说明可以直接写在文档中。需要查询一个值、追溯其源文件行号，或核验某项声明时，再将其提取为事实。例如，生成的参数表可以派生自字段实体。参数变成必填时，就能找到受影响的页面。参阅[契约验证与变更影响](/zh-CN/sdk/contracts/)。
