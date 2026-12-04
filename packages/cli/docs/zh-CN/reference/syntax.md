# 内容语法

| 文件          | 用途                 |
| ----------- | ------------------ |
| `.md`       | 正文、代码示例、链接和图片      |
| `.mdx`      | 正文及提示、选项卡、步骤等语义组件  |
| `.doc.json` | 编辑器、生成器或集成所用的结构化内容 |
| `.ts`       | 多宿主共用的类型安全语义内容     |
| `.tsx`      | 原生页面、语义模块，或两者结合    |

将页面保存在 `content/pages` 下。例如，`content/pages/guide/retries.ts` 对应 `/guide/retries/`。辅助文件放在以下划线开头的目录，例如 `content/pages/guide/_components/`。

## Markdown

在标题上方使用 frontmatter 填写 `id`、`title`、`description` 或 `order` 等元数据。省略 `title` 时，首个标题作为页面标题。

## MDX

语义 MDX 接受编译器可以按读取方式投影的字面量内容。内置组件包括提示、步骤、选项卡、代码组、卡片、手风琴、文件树、安装命令、更新记录和附文字稿的媒体。为代码组各条目设置不同标签。将选项卡绑定到上下文时使用稳定值。

项目专用标签应在 `docs.config.ts` 通过 `defineComponent` 注册。为终端、搜索和 Agent 提供 Markdown 表示。需要交互呈现时加入 Web 模块。导入组件及任意可执行 MDX 需要显式的迁移或投影。

### 代码、图表和解析内容

`CodeBlock` 接受代码字面量或一段代码围栏子元素。用 `language` 选择语法。用 `Diff`、`Math` 或 `Mermaid` 取得相应的可移植围栏和浏览器渲染器。

```mdx
<CodeBlock language="sh" code="docs check" />
<Diff code="+version=2" />
<Math code="x^2" />
<Mermaid code="graph LR; Draft-->Published" />
```

每个代码元素接收一个来源。多行示例可使用代码围栏子元素。

引用标签按当前文档的上下文解析。使用 `Value` 读取绑定值，`Reference` 引用语义实体，`APIReference` 引用 API 操作，`Include` 组合具名章节或固定的软件包导出。将 `Include` 放在页面顶层。需要固定底层事实时，为实体引用传入 `factRevision`。

```mdx
<APIReference entity="api:reference/backup-api/listBackups" />
<Include ref="sdk/reader" section="body" />
```

`Playground` 的 `ref` 应在示例注册表中声明。浏览器渲染器不可用时，示例的可移植投影会标识示例并说明操作方式。见[发现和验证示例](../sdk/resource-generation.md)。

## 原生 JSON

结构化页面使用 `*.doc.json` 命名。稳定的块 ID 使编辑器能检查和更新指定块。下方的完整文档可保存为 `content/pages/handbook/retention.doc.json`。

```json
{
  "schemaVersion": 2,
  "kind": "document",
  "title": "Backup retention",
  "blocks": [
    {
      "blockId": "policy",
      "type": "markdown",
      "value": "Keep a daily backup for seven days."
    }
  ]
}
```

编辑器、生成器或集成需要寻址单个块时，选择 JSON。手写同一句说明可以直接用 Markdown 文件。跨输出引用文档或语义事实的方式见[文档标识](../sdk/identity.md)。

## TypeScript 和 TSX

### 语义 TypeScript

默认导出 Content API 的块、块数组或组。语义 `.ts` 或 `.tsx` 文件可供 Solid、React 和 Next.js 使用。这个完整示例可保存为 `content/pages/guide/retries.ts`。

```ts
import { content } from "@docs-sdk-dev/core/content"

export const meta = { title: "Retry a request" }

export default content.group([
  content.heading("Configure retries"),
  content.paragraph("Start with three retries."),
])
```

对于[已注册的内容类型](../framework/extensions.md)，请使用作用域内的构建器。

用 `content.group` 组合字面量块。通过 `content.text`、`content.inlineCode`、`content.link` 或 `content.image` 构建文本及行内片段。用 `content.markdown`、`content.paragraph`、`content.heading`、`content.code`、`content.list` 和 `content.table` 构建块。结构可移植，包括代码块的语言和表格单元格的顺序。

用 `content.reference` 和 `content.include` 构建语义链接和内容组合。通过 `content.value`、`content.dynamic`、`content.tabs` 和 `content.scope` 绑定捕获值。用 `content.restrict` 包裹受限块会保留其访问条件。`content.example` 将已注册示例投影到页面。可用 `content.extend` 为[已注册类型](../sdk/extensions.md)派生可复用的构建器。

[Content API 声明](api/core-content.md)列出结构化块、标注和自定义投影器的确切类型。JSON 使用带 `type` 判别字段的对象表示同样的内容。字面量块类型有 `markdown`、`paragraph`、`heading`、`codeBlock`、`list`、`blockquote`、`table` 和 `media`。组合块还包括 `value`、`include`、`reference`、`custom` 和 `slot`。行内类型有 `text`、`code`、`strong`、`emphasis`、`strikethrough`、`hardBreak`、`link`、`image` 和 `annotation`。

### 原生与混合 TSX

默认导出原生组件。导出 `body` 作为 Markdown、搜索、目录、Reader 和 Agent 工具共用的规范正文。视图将正文与自己的界面组合。任选一个示例保存为 `content/pages/guide/retries.tsx`。

* **Solid**

  ```tsx
  import { createSignal } from "solid-js"
  import { content } from "@docs-sdk-dev/core/content"
  import { Content } from "@docs-sdk-dev/solid"

  export const meta = { title: "Retry a request" }
  export const body = content.group([
    content.heading("Configure retries"),
    content.paragraph("Start with three retries."),
  ])
  export const interactive = true

  export default function RetryPage() {
    const [limit, setLimit] = createSignal(3)
    return (
      <div>
        <Content content={body} />
        <button type="button" onClick={() => setLimit(limit() + 1)}>
          Retry limit: {limit()}
        </button>
      </div>
    )
  }
  ```

  Solid Site 视图需要浏览器状态或事件处理器时，用 `interactive = true` 激活。

* **React**

  ```tsx
  import { useState } from "react"
  import { content } from "@docs-sdk-dev/core/content"
  import type { NativePageProps } from "@docs-sdk-dev/react/server"

  export const meta = { title: "Retry a request" }
  export const body = content.group([
    content.heading("Configure retries"),
    content.paragraph("Start with three retries."),
  ])
  export const interactive = true

  export default function RetryPage({ children }: NativePageProps) {
    const [limit, setLimit] = useState(3)
    return (
      <div>
        {children}
        <button type="button" onClick={() => setLimit(limit + 1)}>
          Retry limit: {limit}
        </button>
      </div>
    )
  }
  ```

  独立 React 入门项目会对这个视图执行水合，因为它导出了 `interactive = true`。宿主将已编译的 `body` 作为 `children` 传入。

* **Next.js**

  ```tsx
  import { content } from "@docs-sdk-dev/core/content"
  import type { NativePageProps } from "@docs-sdk-dev/react/server"

  export const meta = { title: "Retry a request" }
  export const body = content.group([
    content.heading("Configure retries"),
    content.paragraph("Start with three retries."),
  ])

  export default function RetryPage({ children }: NativePageProps) {
    return (
      <div>
        {children}
        <aside>Check your service's retry policy before raising the limit.</aside>
      </div>
    )
  }
  ```

  将页面保留为服务端组件。需要浏览器状态或事件处理器时，导入含 `"use client"` 指令的独立组件。渲染和激活由 App Router 控制。

让编译后的正文保持可见，并保留原有标题顺序。页面完全由原生视图呈现时，导出 `projection.markdown`，让可移植输出也有面向读者的说明。布局和已有文档的自定义视图见[编写页面](../site/authoring.md)，宿主配置见[选择 Web 宿主](../framework/hosts.md)。
