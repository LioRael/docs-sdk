---
description: "在页面旁展示相关链接、属性和来源信息，并且无需改写页面即可移动它们。"
---

# 相关链接与页面信息

把链接和页面信息声明为页面数据，由 Site 负责摆放。相关链接以紧凑按钮的形式显示在描述下方。属性、来源或参考等其他信息显示在大纲栏中，位于目录和页面操作之间。移动某一项只改变 Web 布局：Markdown、manifest、Reader 和 Agent 输出的内容保持不变。

## 添加相关链接 [#add-related-links]

在页面 frontmatter 的 `links` 下列出链接：

```yaml title="content/pages/components/select.md"
---
title: Select
description: A control for selecting a value.
links:
  - label: Base UI
    href: https://base-ui.com/react/components/select
  - label: API reference
    href: /reference/api/select/
  - label: Source
    href: https://github.com/example/ui
    icon: github
---
```

构建站点并打开页面。三个链接在描述下方排成一行，窄屏时自动换行。指向其他站点的链接在新标签页打开并显示箭头。没有 `links` 的页面不会多出任何界面。

| 字段          | 用途                                                                                            |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `label`       | 显示的文字，必填。                                                                              |
| `href`        | HTTP(S) 或 `mailto:` 地址、`/guide/` 这样的站内路径，或相对于当前页面的路径。其他协议会被丢弃。 |
| `icon`        | `github`，或主题的 `NavigationIcon` 能渲染的任意名称。                                          |
| `description` | 悬停提示。                                                                                      |
| `when`        | 基于页面维度的[条件](/site/editions/)，例如 `{ framework: react }`。                            |

每个版本可以在自己的 frontmatter 中列出链接。同一页面需要按维度值显示不同链接时，使用 `when`。相关链接与 **打开 Markdown** 等页面操作相互独立。

## 移动或改变展示方式 [#move-or-restyle-an-item]

每类信息都是一个带稳定 ID 的展示项。`links` 读取 `links` 字段，`metadata` 显示 [`showMetadata`](/site/metadata/#set-and-display-custom-fields) 中列出的字段。其他 ID 读取同名的自定义字段。在 `presentation.items` 中修改展示位置或方式：

```yaml
---
title: Select
links: [...]
dependencies:
  "@ui-sdk/solid": 0.1.0
presentation:
  items:
    links: { region: outline.after, variant: list, label: Related }
    dependencies: { region: outline.after, label: Dependencies }
---
```

修改 `region` 即可移动一项，无需在原位置删除。在单个页面上把某项设为 `false` 可以隐藏它，例如 `links: false`。

| 字段       | 取值                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| `region`   | 展示位置。没有默认位置的项显示在 `outline.after`。                                                       |
| `variant`  | 展示方式。省略时由数据决定：链接列表显示为 `buttons`，对象显示为 `properties`，字符串列表显示为 `tags`。 |
| `order`    | 在区域内的顺序。没有设置顺序的项按声明顺序排在后面。                                                     |
| `label`    | 显示在该项上方的简短标题，适合大纲栏。                                                                   |
| `field`    | 当读取的自定义字段与项 ID 不同时，指定字段名。项 ID 是 `references` 等保留页面字段时也需要设置它。       |
| `replaces` | 该项在 Web 上代替显示的文档章节。                                                                        |

| 区域             | 位置                                                     |
| ---------------- | -------------------------------------------------------- |
| `article.header` | 标题和描述下方。`links` 和 `metadata` 的默认位置。       |
| `article.before` | 标题上方。                                               |
| `article.after`  | 文章末尾的翻页导航之后。                                 |
| `outline.before` | 大纲栏顶部。                                             |
| `outline.after`  | 目录与页面操作之间。                                     |
| `content`        | 指定章节之前或之后。用 `before` 或 `after` 填写章节 ID。 |

| 展示方式     | 效果                                           |
| ------------ | ---------------------------------------------- |
| `buttons`    | 链接显示为可换行的一排紧凑按钮。               |
| `list`       | 每行一个链接，外部链接附带目标域名。           |
| `inline`     | 链接显示为一行文字。                           |
| `properties` | 对象显示为标签和值，值可以是文本、链接或列表。 |
| `tags`       | 字符串显示为小标签。                           |
| `text`       | 单个字符串。                                   |

## 为站点、目录或模板设置默认值 [#set-defaults-for-a-site-directory-or-template]

同一项的设置从最宽的层级到页面逐字段合并。后面的 `false` 会隐藏该项，后面的对象会让它以默认位置重新出现。

1. 内置默认值，然后是主题和扩展的主题层。
2. `docs.config.ts` 中站点的 `site.theme.presentation`。
3. 生成该页面的模板。
4. `_meta.json` 或 `_meta.ts` 中的 `defaults.presentation`，从内容根目录一直到页面所在目录。
5. 页面 frontmatter。

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    theme: {
      presentation: {
        items: {
          links: { region: "article.header", variant: "buttons" },
          metadata: { region: "outline.after", label: "Details" },
        },
      },
    },
  },
})
```

```json title="content/pages/components/_meta.json"
{
  "defaults": {
    "presentation": { "items": { "links": { "variant": "list", "region": "outline.after" } } }
  }
}
```

模板通过 `presentation: { items }` 为它生成的所有页面设置默认值。继承该模板的模板会沿用这些设置，并可以只修改个别字段。

## 在大纲旁显示章节 [#show-a-section-beside-the-outline]

模板页面可以把某个章节移到展示项中。用 `replaces` 指定章节，并让该项自身没有数据：

```ts
import type { PresentationItems } from "@docs-sdk-dev/reader"

// 在模板定义中以 `presentation: { items }` 传入。
export const items: PresentationItems = {
  install: { region: "outline.after", label: "Install", replaces: "install" },
}
```

Web 会在大纲栏中显示 `install` 章节，并把它从正文和目录中移除；发布的 Markdown 仍按阅读顺序保留该章节。如果该项的字段中也有数据，则显示数据，章节同样不会出现在 Web 正文中。[Skill 页面](/site/skills/#change-the-skill-page)用这种方式展示参考文档和来源信息。Markdown 和 MDX 页面的正文是一个章节，因此 `content` 位置只能在它之前或之后。

## 自定义渲染 [#render-an-item-yourself]

主题可以按展示方式名称或项 ID 注册渲染器。渲染器会收到该项、页面以及作为 `children` 的内置渲染结果：

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  presentation: {
    items: { dependencies: { region: "outline.after", variant: "packages" } },
    renderers: {
      packages: ({ item }) => (
        <ul>
          {Object.entries(item.value as Record<string, string>).map(([name, version]) => (
            <li>
              <code>{name}</code> {version}
            </li>
          ))}
        </ul>
      ),
    },
  },
})
```

React 的 `defineTheme` 接受同样的 `presentation` 对象。扩展的主题层也可以用同样方式提供展示项和渲染器，后面的层按 ID 覆盖前面的层。

## Islands 的大纲栏 [#the-outline-column-in-islands]

Islands 的大纲栏依次分为三部分：目录、来自 `outline.after` 展示项和 `outline.after` 插槽的补充内容，以及页面操作。没有内容的部分不占空间；没有目录的页面仍会显示补充内容和页面操作。窄屏时，这三部分出现在 **本页目录** 菜单中。每一项只会出现在一个区域。

## 其他输出包含什么 [#what-other-outputs-include]

展示项的数据属于自定义元数据。manifest 和 Reader 以 `meta` 发布这些数据，并以 `presentation.items` 发布解析后的设置。发布的 Markdown 和搜索内容包含页面正文，也包括在 Web 上被展示项替代的章节。如果希望 Agent 在正文中读到链接文字，请同时把它写进正文。
