---
description: "用 Markdown、MDX 或 TypeScript（TS）编写语义化文档，隐藏未发布的草稿，或展示组件实时预览。"
---

# 编写文档页面

在文档内容目录中添加文件。例如，`content/guide/recovery.md` 会发布到 `/guide/recovery/`。运行 `docs dev` 预览 Docs Site。开发时可以用 `docs dev --ssr` 按请求渲染页面。

使用 `index.md` 或 `index.mdx` 作为目录首页。在 `content/guide/` 和 `content/pages/guide/` 中，它都发布到 `/guide/`，文档 ID 保持为 `guide/index`。当 `/guide/index/` 等旧 URL 未被占用时，它们会重定向到目录首页。设置 `route: /guide/index/` 可保留这个 URL 为规范路由。`page.md` 与其他具名页面一样，发布到 `/guide/page/`。

| 格式        | 用途                                           |
| ----------- | ---------------------------------------------- |
| `.md`       | 正文、代码示例、链接和图片                     |
| `.mdx`      | 正文和受支持的内容组件，例如提示、选项卡和步骤 |
| `.doc.json` | 由编辑器、集成工具或生成器写入的结构化内容     |
| `.ts`       | 根据数据或共享片段构建类型安全的语义内容       |
| `.tsx`      | 原生组件页面、语义模块，或兼具两者             |

可在项目配置中用 `pageDiscovery` 包含、排除或映射相对于项目根目录的路径。将辅助模块放在名称以下划线开头的目录，例如 `content/_components/`。每篇文档的每个版本应有且只有一个源文件。如果两个源文件解析到同一路由，请在源目录中解决冲突。

## 从搜索和公开页面中隐藏草稿 [#hide-a-draft]

在 Markdown 或 MDX 文件开头添加 `draft: true`，即可在公开构建和搜索中隐藏该页面，本地预览仍可访问。

```md
---
draft: true
---

# 预览下一版
```

运行 `docs dev` 查看草稿。运行 `docs build` 后，检查公开路由、搜索索引和 Markdown，确认都找不到草稿。JSON 文档和生成记录直接设置 `draft`，TypeScript 页面在 `meta` 导出中设置。公开页面不能嵌入草稿，构建时也会排除草稿记录拥有的资源。

## 为同一目录设置默认值

在相关页面旁添加 `_meta.ts` 或 `_meta.json`。其中的 `defaults` 适用于该目录及其所有子项。页面仍可自行设置模板、布局、维度、引用、可见组件、元数据校验模式及导航可见性。

```ts title="content/reference/_meta.ts"
import { defineMeta } from "@docs-sdk-dev/site/config"

export default defineMeta({
  defaults: {
    layout: "full",
    navigation: { hidden: false },
    dimensionDefinitions: {
      channel: { kind: "preference", values: ["stable", "preview"], default: "stable" },
    },
  },
})
```

以离页面最近的目录为准。维度和上下文值按键合并。用 `null` 清除继承的普通设置，或按键移除某个维度或上下文值。版本目录的路径仍保留版本号或语言代码。引用列表和允许使用的组件列表会整组替换继承的值。具名的 `metadataSchema` 会从项目配置的 `metadataSchemas` 中选择一个 Standard Schema。

页面必须通过每一层作用域的访问规则。上下文默认值必须使用已声明的键。设置 `locked` 后，下级无法修改该值。目录元数据可以收紧已有授权。要查看某个默认值来自哪里，运行 `docs explain /reference/recovery/`。

在 `guide.md` 旁放置 `guide.meta.ts` 或 `guide.meta.json`，即可为单页设置默认值。TypeScript 文件默认导出可序列化对象。Frontmatter 优先于这些默认值。配套文件、正文和上层目录的访问规则会累积。每个章节的访问规则只需在一处声明。

## 在 Markdown 正文中使用 value.json [#share-build-time-values]

参见[让多篇 Markdown 文档共用一个版本号](/zh-CN/site/authoring/shared-values/)中的 `content/value.json` 示例。Markdown 正文中的 `{{version}}` 会读取最近作用域的 Value。

项目根目录的 `value.json` 或 `value.ts` 作用于整个项目，放在 `content/` 或其他父目录时作用于其下的页面。同名配套文件 `setup.value.json` 只作用于 `setup.md` 或 `setup.mdx`。最近的声明按键替换；对象和 `null` 也遵循这条规则。

MDX 可以用 `<Value ref="registry#name" />` 读取字段。配置数据、阅读偏好和 Include 参数仍使用各自的显式命名空间。

在 MDX 中使用 `<Value ref="registry#name" format="code" />`，可将解析后的值渲染为行内代码。普通 Markdown 反引号内的内容保持原样，方便直接展示值引用的语法。

TypeScript 文件默认导出相同的 JSON 结构，并使用项目可信的构建配置运行。它导入的文件受项目输入快照约束。出现在文档中的值也可能进入已发布的 Markdown、搜索和 Agent 输出。用 `values.computed` 注册可信计算。不需要输入的计算写作 `{{compute.name}}`，需要传入 JSON 输入时写作 `{{compute(name,{"version":"v2"})}}`。

## 从动态目录生成页面 [#generate-pages-from-dynamic-folders]

将目录命名为 `[product]` 可声明路由参数。在该目录的 `_meta.json` 里列出允许的键。键用于组成稳定标识，URL 需要不同拼写时可以单独设置 slug。

```json title="content/products/[product]/_meta.json"
{
  "params": {
    "product": [{ "key": "toolkit", "slug": "ui" }, "cli"]
  }
}
```

嵌套目录可以用本地 Source 枚举记录。Source 从 `routeParameters` 读取父级的稳定键。源记录的 ID 成为稳定键，可选的 slug 成为 URL 路径段。

```json title="content/products/[product]/[version]/_meta.json"
{ "params": { "version": { "source": "./source.ts" } } }
```

```ts title="content/products/[product]/[version]/source.ts"
import { inlineSource } from "@docs-sdk-dev/core/sources"

export default inlineSource(({ routeParameters }) => {
  const id = routeParameters?.product === "toolkit" ? "v2" : "v1"
  return [{ id, title: id, data: {} }]
})
```

在目录内添加 `index.md` 作为入口，也可添加 `installation.md` 等具名页面。Source 返回空列表时，对应绑定不会生成页面。Markdown 中的 `{{resource.route#params.product}}` 读取当前产品的稳定键。同一绑定下页面之间的相对链接会跳转到生成后的 URL。Value、模板和元数据仍沿实际源文件所在目录解析。

如果 Source 已经返回完整的组合，在叶目录的 `_meta.json` 中声明 `"routeTuples": { "source": "./source.ts" }`。每条记录的 `data.params` 必须为各路径参数提供稳定字符串，或包含 `key` 和 `slug` 的对象。叶目录下的文档共用这份组合。组合已经枚举路径中的全部参数，因此 `params` 不能再为这些参数列出值或指定 Source。

运行 `docs typegen --project > docs.generated.d.ts`，通过仅类型导入检查文档链接、锚点、动态路由参数、作用域 Value、模板和 Source 数据。组件属性、模板和 Source 可使用显式提供的可移植 JSON Schema，也可使用兼容的 Standard JSON Schema 转换器。生成的类型区分作者填入的组件属性和模板输入，以及校验后的模板数据和 Source 记录。配置型 Source 可以校验并转换加载器返回的原始记录。按约定发现的 TypeScript 资源也可以沿用运行时校验器或 Source 的类型。使用 `DocumentValues<"/guide/install/">` 和 `DocumentTemplate<"/guide/install/">` 获取该路由生效的 Value 与模板。向 `DocumentSourceBinding` 和 `DocumentSourceData` 传入绑定了 Source 的路由，可获取所选 Source 和记录或它的数据类型。文档链接的锚点按具体路由和语言版本检查。 使用 `RouteParameters<"/catalog/ui/v1/">` 获取该路由的精确参数。若 `ui` 是 `kit` 的 URL 别名，返回类型中的参数仍为 `kit`。

要用路径参数表示文档版本，可在参数配置中指定已声明的维度，例如 `"release": { "dimension": "version", "values": ["v1", "v2"] }`。路径使用参数值，文档身份中的版本使用 `version` 维度。普通参数仍区分不同文档。由 `routeTuples` 提供取值时，只需声明维度，例如在 `routeTuples` 所在的 `_meta.json` 或上级目录的 `_meta.json` 中写入 `"params": { "release": { "dimension": "version" } }`。

同一项目的 TypeScript 代码可以从 `.docs-sdk/project.d.ts` 导入 `DocumentId`、`DocumentRoute` 和 `DocumentScope`。Site 会在成功构建后重新生成声明。`DocumentRoute<"guide/start">` 包含该文档各个已发布版本的路径。运行 `docs explain /guide/start/` 可以查看路由及其来源绑定。

要诊断标题链接，运行 `docs explain "/guide/start/#installation" --format json`。`anchor` 会检查当前阅读上下文编译出的标题、章节或显式锚点。可以传入带路径前缀的路由，也可以传入与配置站点同源的完整 URL，包括其中的 `ctx.*` 或 `pm` 查询参数。

## 编写正文

在引用块的第一行单独写 `> [!NOTE]`、`> [!TIP]`、`> [!IMPORTANT]`、`> [!WARNING]` 或 `> [!CAUTION]`，即可添加提示。在 `> [!STEPS]` 后写有序列表，在 `> [!CODEGROUP]` 后写标题或语言各不相同的围栏代码块。标记与列表或代码块之间留一个带 `>` 的空行。它们与对应的 MDX 组件采用同样的渲染方式。

```markdown
# Restore a backup

Download the archive for the release you want to restore.

## Check the archive

Compare its SHA-256 digest with the checksum in the release notes.
```

第二个标题对应 `/guide/recovery/#check-the-archive`。在 frontmatter 中设置 `description`，为搜索提供摘要。需要醒目提示或分步说明时，可以使用[受支持的 MDX 组件](/zh-CN/site/content-components/)。把共享资源放在 `public/` 下，并通过以站点根目录为基准的路径引用，例如 `/images/restore.png`。

使用模板的页面可在同目录按文档名和章节 ID 添加配套文件。例如，`recovery.setup.section.mdx`（或 `.section.md`）替换 `recovery.md` 的 `setup` 章节。配套内容属于该文档，链接和资源以配套文件所在位置为准。文档在章节配置中显式设置的 `replace` 或 `omit` 优先。新增模板未声明的章节时，用 `position` 指定它与现有章节的相对位置。

自定义 frontmatter，例如 `author` 或 `difficulty`，可供模板与结构化查询使用。需要让读者看到某个字段时，用 `showMetadata` 显式选择。需要追踪其他来源时，查看[内容派生](/zh-CN/site/editions/)。展示元数据和自定义字段的区别见[元数据](/zh-CN/site/metadata/)。

## 展示组件实时预览 [#interactive-component-preview]

将 `counter.solid.tsx` 放在页面旁，并默认导出组件。MDX 中使用 `<Example ref="./counter" />`。Markdown 中使用 `:::example ./counter` 开始区块，另起一行用 `:::` 结束。引用以所在文件为基准解析。示例文件不会生成页面路由。同一文件名前缀也可以提供 React、Vue 或 Svelte 实现。在 `_meta.json` 或项目配置中声明 `framework` 阅读偏好，设置默认实现并让读者在可用的实现间切换。

## 将图片和下载文件放在文档旁 [#keep-images-and-downloads-beside-a-document]

用相对于链接所在文档的路径引用已捕获的图片和下载文件。例如，`![接收器示意图](./images/receiver.svg)` 和 `[检查清单](./receiver.txt)` 会发布对应文件，并记录它们的来源。用 `docs move` 审阅并移动文档到其他目录时，相对链接会随之更新。需要固定 URL 的全站文件可以放在 `public/`。

## 用 TypeScript 构建语义页面

将下面的示例保存为 `content/guide/installation.ts`。默认导出与原生 JSON 文档共用结构化内容格式和投影流程。

```ts
import { content } from "@docs-sdk-dev/core/content"

export const meta = {
  title: "Install the CLI",
  description: "Create and build your first documentation site.",
}

export default content.group([
  content.heading("Create a project"),
  content.code("npm create docs-sdk@latest", "sh"),
  content.paragraph("Run the generated project's development command."),
])
```

默认导出可以是单个块、块数组或组。可以用普通 TypeScript 从有类型的记录构建内容块，或导入共享片段。如果项目[注册了内容类型](/zh-CN/framework/extensions/)，请导入作用域内的 `content` 构建器。它的校验模式、投影和渲染器与其他编写格式共享。某个引用需要在正文编辑后仍然有效时，应为块声明稳定的 ID。同一语义文件可用于 Solid、React 和 Next.js。

## 渲染原生页面

在 `.tsx` 文件中默认导出一个组件。下面的 Solid 示例继承 Docs Site 的默认页面框架。Solid 视图需要在浏览器中激活交互时，设置 `interactive`。静态视图在服务端渲染，组件无需进入浏览器的页面模块包。

```tsx
import { createSignal } from "solid-js"

export const meta = { title: "Retry playground" }
export const interactive = true
export const projection = {
  markdown: "Try changing the retry limit in the web playground.",
}

export default function RetryPlayground() {
  const [limit, setLimit] = createSignal(3)
  return (
    <button type="button" onClick={() => setLimit(limit() + 1)}>
      Retry limit: {limit()}
    </button>
  )
}
```

导出 `layout = "full"` 可使用主题的全宽布局，导出 `layout = false` 可使用自己的页面框架。也可以通过名为 `Layout` 的导出组合宿主现有的布局区域。React 宿主使用 React 编写视图。在 Next.js App Router 中，尽量将页面保留为服务端组件，把交互界面放入单独的 `"use client"` 组件。宿主配置和请求边界见 [Web 宿主](/zh-CN/framework/hosts/)。

### 定制 Islands 首页 [#customize-the-islands-homepage]

独立 Site 可交互选择首页，或传入 `--landing index`。非交互模式默认为 `mark`。随时可在 `content/pages/index.tsx` 修改 `landing.layout`。

- `mark` 居中展示标志和两个主要链接。
- `poster` 突出 `headline` 的最后一行。
- `index` 逐行列出链接，可配 `icon`、`description` 和 `indicator`。

用 `height` 设置最小高度，支持像素数值、`rem`、`svh` 或 `auto`。用 `logo: false` 隐藏标志。可调节 `silk.speed` 和 `silk.interactive`，或把 `visual` 设为 `"none"` 或 `{ src, alt }`。在 `site/style.css` 中为 `[data-docs-islands-landing]` 设置 `--docs-landing-share`、`--docs-landing-row-height` 和 `--docs-landing-accent`。

自建路由从 `@docs-sdk-dev/site/landing` 导入 `renderLandingHero`，加载 `@docs-sdk-dev/site/landing.css`，在 `[data-docs-islands-landing]` 内渲染返回的 HTML。同步更新元数据和 Markdown 投影。

省略 `layout` 可保留截图布局。将 `previews.desktop` 或 `previews.mobile` 设为 `{ src, alt, darkSrc? }`。两者都有时平板优先桌面图，手机优先移动图。`entrance: true` 在宽度超过 760px 且未启用减少动态效果时，为直接访问和刷新添加入场动画。

## 在视图中渲染语义内容

导出 `body` 作为正式正文，并用宿主的 `Content` 组件渲染。编译后的正文为 Reader、搜索和 Agent 工具提供一致的标题锚点和投影。请让视图保留相同的章节顺序，并确保锚点可见。

```tsx
import { content } from "@docs-sdk-dev/core/content"
import { Content } from "@docs-sdk-dev/solid"

export const meta = { title: "Retry a request" }
export const body = content.group([
  content.heading("Set the limit"),
  content.paragraph("Start with three retries and increase the delay after each failure."),
])

function RetryExample() {
  return <aside>Try a request with your project's retry settings.</aside>
}

export default function RetryGuide() {
  return (
    <div>
      <Content content={body} />
      <RetryExample />
    </div>
  )
}
```

在 React 和 Next.js 中，编译后的正文通过 `children` 传入视图。使用 `@docs-sdk-dev/react` 的 `NativePageProps` 为属性标注类型。`document` 属性提供公开标题、路由和文档标识。其他独立的语义片段可用宿主的 `Content` 渲染器呈现。如果独立片段使用了已注册的内容类型，请传入相应注册表的 `projections`。

```tsx
/** @jsxImportSource react */
import type { NativePageProps } from "@docs-sdk-dev/react/server"

export default function RetryGuide({ children }: NativePageProps) {
  return <div className="retry-guide">{children}</div>
}
```

## 为已有页面添加自定义视图

将 `recovery.render.tsx` 放在 `recovery.md` 旁，即可在 Site 或 Next.js 里替换页面正文。路由、标题、外层布局和可移植内容仍由文档定义。通过组件的 `children` 属性渲染原正文，并保留文档的标题锚点。

在 `docs.config.ts` 中将视图关联到已有源文件。源文件保留路由、标题、版本和语义正文。Solid 视图使用 `<Content />` 渲染原正文，React 视图则使用 `children`。

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  pages: [
    {
      id: "recovery",
      scope: "guide",
      title: "Recovery",
      file: "content/recovery-body.md",
      nativeView: { module: "site/recovery-view.tsx", layout: "full" },
    },
  ],
})
```

完全由原生视图渲染的页面，可用 `projection.markdown` 提供可移植的说明。需要在不同输出中保持一致的事实或步骤，应写在 `body` 中。发布的投影描述编写时定义的内容，浏览器可以随读者操作显示额外状态。如果静态 Solid 页面没有可移植内容，Site 搜索可索引渲染后 HTML 中带有显式且唯一 ID 的可见标题。此类结果会标记为来自网页的观测内容。要发布可移植的 Markdown，仍须编写投影。

受访问控制的内容应保留语义 `body` 或可移植投影。独立的 Solid Site 会为受保护的路由渲染已授权的投影。Next.js 也可以通过[请求级加载器](/zh-CN/framework/hosts/#reuse-a-host-session)渲染受保护的服务端组件。

编辑后运行 `docs check` 和 `docs build`。打开页面，检查链接与交互控件，再与 `docs read` 或 `docs context` 的结果比较。TypeScript 编写流程会在构建时执行受信任的项目代码。请将密钥和仅供服务端使用的导入放在浏览器组件之外。Reader 和 Agent 可以查询发布数据，无需加载项目源文件。

## 移动和重命名内容

运行 `docs move /guide/install/ get-started/install` 预览移动。Docs SDK 会保留文档的逻辑 ID，检查新路由，并改写能解析的静态链接和受影响的导航锚点。预览会列出具体文件改动、路由变化、语义影响摘要以及待复核的发现项。如果旧外部链接需要继续有效，请在预览和应用命令中都加上 `--redirect`。

用 `docs move /guide/install/ get-started/install --apply <review>` 应用已复核的移动，其中 `<review>` 是预览输出的复核摘要。并发编辑源文件会令该复核失效。如需恢复移动前的内容，请在再次编辑这些文件前运行 `docs rename undo <review>`。

本地资源 ID、上下文键和维度值也适用相同的预览和应用流程。

```sh
docs rename resource template:reading daily
docs rename context project-goal reading-goal
docs rename dimension en-us en --dimension locale
```

字面量引用可以在其所属文件中更新。生成记录、计算得出的定义以及外部包可能需要修改其输入。如果移动会改变实际访问权限或上下文锁定，命令会拒绝执行。预览和应用都基于本地项目，复核后的结果由 `docs build` 发布。

写好页面后，按[组织页面和导航](/zh-CN/site/navigation/)将它加到读者可以找到的位置。
