---
description: "复用文档结构、展示筛选后的集合，并为正文保留唯一可编辑的源文件。"
---

# 在站点中复用内容

运维指南和入门指南可能都需要同一套恢复步骤。把这套步骤放在具有稳定标识的独立页面或章节中。读者可以离开当前页时，链接过去即可。如果读者需要在当前页直接按步骤操作，而且可以保留来源及其访问策略，就内嵌这段内容。

页面结构相同、数据不同时，使用模板（Template）。例如，每个版本可以用相同的章节 ID，为共享的检查清单提供各自的改动。集合（Collection）可以归组或生成多篇文档。视图（View）为文档提供有序的展示方式，例如列出最近三个版本，或只展示数据库相关指南。

| 要修改的内容               | 编辑位置                          |
| -------------------------- | --------------------------------- |
| 普通指南的文字             | 对应的 Markdown、MDX 或结构化文档 |
| 重复生成的章节结构         | 模板声明                          |
| 哪些已发现记录可以生成文档 | 源数据选择规则或集合的筛选条件    |
| 读者从哪里找到指南         | 目录元数据、导航编排或视图        |
| 某个原生宿主的渲染规则     | 宿主的视图或主题渲染器            |

## 生成版本指南

按照[生成参考文档](/zh-CN/framework/generation/#give-repeated-pages-a-structure)的说明，定义以章节 ID 为键的模板。在新页面的 frontmatter 中使用 `template` 和 `data` 绑定模板及数据。普通页面继续独立存放。

在目录元数据中使用文档 ID 安排生成页面的位置。如果同一页面属于多个栏目，为原来的文档标识添加第二个导航位置即可。两个入口都应指向同一路由。

使用模板的页面可从同目录的 Source 读取数据。以 `guide/install.md` 为例，`guide/install.source.ts` 优先于最近目录中的 `source.ts`。同名 Source 先匹配页面 ID，再尝试绑定唯一符合上下文的记录。目录 Source 按页面 ID 匹配记录。

可以设置 `sourceBinding: { source: "guide/install", record: "server" }` 显式选择 Source 和记录，或设置 `sourceBinding: null` 关闭自动绑定。显式提供的模板数据可以覆盖记录中的字段。渲染后的页面保留 Source 的来源与访问要求。

只写了标题的页面也可以直接用同一个 Source 提供正文。让记录返回 `replace: { markdown: "按步骤安装。" }` 或其他可移植的 Content。手写正文优先，显式选择记录时可由记录取代正文。页面保留原有标题、ID 和路由。

## 核对集合中的改动

编辑前，对生成的路由运行 `docs explain`，检查它给出的资源，再用 `docs impact` 对比内容和链接。如果某个覆盖项修改了模板章节，分别检查使用覆盖项的页面和继承默认值的页面。对照核验生成的 Markdown 和浏览器中的文章。

## 为复用文档传入 Props

把共享 Markdown 或 MDX 放在 `_shared` 目录，由使用方通过相对路径引用。共享文档没有自己的路由。

```mdx
---
title: 安装
props:
  package:
    type: string
  version:
    type: string
    default: latest
---

安装 {{props.package}}@{{props.version}}。
```

```mdx
<Include src="./_shared/installation.mdx" with={{ package: "@docs-sdk-dev/solid" }} />
```

Props 支持字符串、数字、布尔值、null、数组和对象。使用 `required: false` 声明可选输入。正文要读取的可选输入可以提供默认值。独立发布的页面需要为必填输入提供默认值。组件可通过 `ref("props.package")` 读取输入，Include 可用同样的引用转发给下一级文档。显式 `key` 在移动 Include 时保留锚点前缀。

## 引用包中的可交互文档

发布者在命名导出上声明 `component: true`，用公开 MDX 页面作为组件来源。若组件 Props 必填且没有默认值，可用 `component: { file: "content/pages/guide/_shared/control.mdx" }` 指定共享源，同时提供一份公开页面作为普通 Markdown 导出。组件源可嵌套引用已固定版本及清单修订的包导出。

使用方在 `packageIncludes` 固定包版本和清单修订，再用 `<Include package="component-notes" export="control" with={{ label: "示例" }} key="demo" />` 传参。交互组件通过使用方自己的注册表授予能力。多个 Include 实例各自初始化 State。

## 声明文档的局部 State

在 frontmatter 声明初始值，把已注册的交互组件绑定到对应的键。每个 Include 保有自己的 State。

```mdx
---
title: 预览
state:
  radius: 8
  advanced: false
derivedState:
  displayRadius: state.radius
---

<Slider bind:value="state.radius" />

当前圆角为 {{state.radius}}px。

<Preview radius={ref("state.radius")} />

<Switch bind:checked="state.advanced" />

<When test={ref("state.advanced")}>

## 高级配置

导出前先设置圆角。

</When>
```

给代码围栏的语言加上 `docs-values` 可以启用值插值。发布的 Markdown 和搜索索引使用默认 Props 和初始 State。跨文档共享或刷新恢复请使用 [Context 持久化](/sdk/persistence/)。内容权限由 [访问规则](/site/access/) 声明。

`derivedState` 将一个键映射到同一实例内的 State 路径，也可以依赖其他派生键。依赖变化时派生值随之更新，循环依赖和对派生键的写绑定会报错。自行挂载 islands 的宿主可以通过 `snapshot()` 保存实例 State，再显式调用 `restore(snapshot)` 恢复兼容的文档会话。快照保存可写值，恢复时重新计算派生值。
