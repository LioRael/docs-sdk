---
description: "排列手册页面、为分组命名，并在页面迁移后保留指向旧地址的链接。"
---

# 组织页面和导航

`content/` 下的目录用于归组相关页面。页面会自动加入所在目录的导航。需要为分组命名或指定某些页面的顺序时，添加目录元数据。

```ts title="content/handbook/_meta.ts"
import { defineMeta, nav } from "@docs-sdk-dev/site/config"

export default defineMeta({
  title: "Operations handbook",
  pages: ["backup", nav.auto({ sort: "title" }), "faq"],
})
```

可为文件和子目录指定位置，生成页面则使用文档 ID。自动排序项会接收其余页面。用 `sort: "path"` 按名称排序，或用 `sort: "order"` 先按页面 frontmatter 的顺序值、再按标题排序。如果省略自动排序项，未列出的项目会排在显式指定的项目之后。`_meta.json` 接受同样的字段，以 `"..."` 表示自动排序项。

嵌套目录会创建嵌套的导航分组。修改页面标题无需改动文件名。如果译文使用不同的文件名，请在 frontmatter 中显式设置 `id`，使其与另一个版本共享文档标识。在页面的 frontmatter 中设置 `navigation: { hidden: true }`，可将页面从自动导航中隐藏，同时保留路由。

## 为目录或页面设置侧栏 [#set-a-sidebar-for-a-directory-or-page]

在需要共用侧栏的页面旁添加 `navigation.ts` 或 `navigation.json`。子目录可以有自己的文件。单页可以通过 `backup.navigation.ts` 这类同名配套文件使用不同的侧栏。页面或目录元数据里的 `presentation.sidebar` 优先，设为 `false` 会隐藏侧栏。

目录元数据的 `pages` 可以混用文件名和导航节点。使用与 `navigation.ts` 相同的 `nav` 构建器，或在 `_meta.json` 中写入相同的 JSON 节点。页面配套导航文件仍可指定自己的侧栏。若同一目录同时使用元数据导航节点和独立导航文件，构建会报告来源冲突。

```ts title="content/handbook/operations/_meta.ts"
import { defineMeta, nav } from "@docs-sdk-dev/site/config"

export default defineMeta({
  pages: [
    "index",
    nav.group("Operations", [nav.document("handbook/operations/backup")]),
    nav.separator("More topics"),
    nav.auto(),
  ],
})
```

JSON 导航文件接受与 `defineNavigation` 相同的树结构。例如，将下列内容保存为 `content/handbook/navigation.json`，即可把手册页面放进同一组，并省略内部资料目录。

```json
[
  {
    "kind": "directory",
    "path": "handbook",
    "flatten": true,
    "exclude": ["internal"]
  }
]
```

`flatten` 和 `exclude` 作用于自动收录的条目。`children` 里显式添加的条目保留原来的位置。

用 `index` 将目录入口页放在其他条目前。组和目录可用 `defaultOpen: true` 默认展开，或用 `collapsible: false` 始终显示链接。包含当前页面的文件夹会自动展开。

```ts title="content/handbook/navigation.ts"
import { defineNavigation, nav } from "@docs-sdk-dev/core"

export default defineNavigation([
  nav.directory("handbook", {
    index: "handbook/index",
    defaultOpen: true,
    children: [nav.separator("运维"), nav.auto()],
  }),
])
```

分隔项可为链接分组，无需新增路由。无标题的分隔线写作 `nav.separator(undefined, { id: "operations" })`。在导航项上设置 `icon: "book"`，并在 Solid 或 React 主题中提供 `NavigationIcon({ name })`，即可在默认的桌面和移动导航中显示图标。主题无法识别名称时返回 `null`。自定义 Framework 导航树也可使用自己的 `icon` 回调。

在文档 ID 后加上锚点即可链接到其中的标题，例如 `nav.document("handbook/operations/backup#restore")`。每个版本都会链接到自己页面上的同一锚点。未设置 `title` 时，导航项使用该版本的标题文字。若某个版本缺少该锚点，构建会报告错误，因此请用 `## 恢复 [#restore]` 为翻译后的标题保留相同 ID。`nav.link` 中的 URL 在所有版本中保持不变。

## 页面改名后保留原链接 [#move-a-published-page]

移动页面或更改文件名时，保留文档 ID，为旧网址添加重定向。用之前收藏的标题链接检查页面和锚点。

读者可能已经收藏了旧地址。在项目配置中将旧地址重定向到新地址，并更新站内链接。

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  redirects: [{ from: "/guide/recovery/", to: "/handbook/recovery/" }],
})
```

发布前，运行 `docs impact`，以上一次构建为基准核对移除的路由。运行 `docs validate` 检查页面和标题链接。

大型手册可以设置 `site.navigation.sidebar` 为 `"window"`，限制生成的 HTML 中包含的相邻导航链接数量。页面目录取自文档标题。宿主也可以通过 [Reader API](/zh-CN/reference/api/reader/) 读取和筛选同一份目录。

## 按产品组织站点

将发布的导航视图命名为 `products`，即可在 Site 和 React 的默认主题中使用产品导航，包括 Next.js 入门项目。最上层放产品分组，下一层放栏目分组，再下一层是普通侧栏分组。应用的 Navigation Builder 在各版本的上下文中按文档标识解析页面，并使用产品或栏目中的第一篇文档作为入口。

```ts title="content/navigation/products.navigation.ts"
import { defineNavigation, nav } from "@docs-sdk-dev/core"

export default defineNavigation([
  nav.group("Acme Cloud", [nav.directory("cloud/guides", { role: "section" })], {
    id: "cloud",
    role: "product",
  }),
  nav.group("Acme SDK", [nav.directory("sdk/clients", { role: "section" })], {
    id: "sdk",
    role: "product",
  }),
])
```

Docs SDK 自动发现这个文件，并从文件名推导视图 ID `products`。目录节点使用 `_meta` 中的标题和顺序，支持本地化标题和子目录，并纳入当前版本已发布的对应文档。新增页面只需添加文件。

用 `children` 将显式编排与目录自动发现组合，在其余页面和子目录应出现的位置添加 `nav.auto()`。也可以通过 `site.navigation.views` 或安装的 Extension 提供具名视图。目录路径相对于页面根目录，省略 `@locale=zh-CN` 之类的版本目录。

页面第一次出现的位置决定直接访问时显示的产品和栏目。给分组使用不同的 ID，并确保各产品和栏目的第一条路由适合作为入口。视图之外的页面会使用第一个可见产品及其第一个栏目。没有可访问文档链接的分组不会出现在产品和栏目选择器中。侧栏和上一篇、下一篇链接以当前选中的栏目为范围。

在 Site 选择 products 预设后，主题会从视图生成产品切换器和栏目栏。窄屏下，两者都在导航抽屉中。若可见产品名称都以同一单词开头，该单词会成为品牌区域中独立的首页链接。产品切换器可显示本地化的 `description`。产品和栏目链接在静态 HTML 中即可使用。启用 JavaScript 后，品牌菜单支持方向键和键入匹配。搜索默认限定在当前产品内，关闭筛选后可搜索所有有权访问的文档。要跨访问保存读者主动选择的产品，可用 `fromNavigation("products", { role: "product" })` 声明 `product` 阅读偏好，并启用本地持久化。自定义主题和其他宿主可以通过 `reader.navigation(identity, "products")` 使用同一份导航编排。

通过导航编排，可以把一篇文档与其他作用域中的页面归到一起。文档仍保有自己的标识、URL、版本策略和访问规则。需要把生成页面编入同一组时，在分组中使用 `nav.collection("release-notes")`。

## 按区域放置控件 [#place-controls-by-region]

### 就地编辑页面布局

在 Solid Site 的默认布局中运行 `docs dev --workbench`，进入编辑模式后，点区域里的 **Add item**。如果当前页面没有该区域的添加入口，点页头的加号，在 **Placement** 中选择。选择维度或导航视图后可指定展示样式，也可以直接填写链接。在条目之间拖拽可以排序，拖到另一区域的添加按钮可以移动。打开条目菜单，可以原位编辑链接、维度选择器或导航视图，也可以移动或移除条目。改动会写入 `site.theme.chrome.regions`，构建完成后回到编辑模式。修改布局前请先保存或丢弃正文草稿。通过代码组合的区域可直接编辑 `docs.config.ts`。

用目录下方的 **Add item** 添加链接或页面操作。在 Solid Site 中，对应的 `regions.outlineActions` 数组支持链接，以及 `markdown`、`edit`、`back-to-top`、`copy`、`chatgpt`、`claude` 操作。显式设置空数组可隐藏内置操作。AI 助手操作需要公开页面，并配置 `site.url`。

### 通过代码配置区域

使用 Solid Site 或 React Site 时，要让读者切换已有偏好，可以设置 `site.theme.chrome.selectors: ["platform"]`。名称取自站点或当前页面的维度。维度的 `when` 决定它何时可用，`persistence` 决定如何记住选择。只声明偏好不会生成全局选择器。

Solid Site 与 React Site 使用相同的区域配置。切换 `site.renderer` 时，导航配置可以原样保留。要保留站点标题并单独显示分支选择器，可以把品牌项放到数组首位之后，或为它设置 `when` 条件。把下例中 `brand` 的第一项改为 `{ view: "library", presentation: "brand" }`，即可用当前分支名称替换站点标题。保留 `primary` 中的单组标签和 `tree`。调整各自的 `depth`，无需给分组指定产品或章节角色。用 `{ href: "/tablet/", label: "Tablet", when: { platform: "Tablet" } }` 可让链接跟随读者的选择显示。隐藏链接不能限制文档访问。

需要同时展示多个层级时，先在 `content/library.navigation.ts` 定义导航视图。假设它按环境、任务和文档分组，并且站点已有 `/community/` 页面。下面的配置把环境放在品牌旁，任务放在下方，侧栏树从当前任务的子项开始。

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    platform: {
      kind: "preference",
      values: ["Desktop", "Tablet", "Phone"],
      default: "Desktop",
      persistence: "local",
    },
  },
  site: {
    theme: {
      chrome: {
        header: "hidden",
        tree: { view: "library", depth: 2 },
        regions: {
          brand: [{ view: "library", presentation: "picker", label: "Environment" }],
          primary: [{ view: "library", depth: 1, presentation: "tabs" }],
          before: [{ dimension: "platform", presentation: "segmented" }],
          after: [{ href: "/community/", label: "Community" }],
        },
      },
    },
  },
})
```

`depth` 从 0 开始，按当前页面的导航路径向下选取分支。把 `header` 改为 `"top"` 可将品牌和任务移到顶部。每个区域按数组顺序排列。还可以在 `actions`、`article` 和 `outline` 区域放置控件。用 `{ action: "repository" }` 移动仓库链接，或用 `{ component: "status" }` 渲染主题的 `chromeComponents.status`。要添加自定义操作，先在主题中注册 `chromeComponents.feedback`，再把 `{ action: "feedback" }` 放到一个区域内。使用未注册的名称会导致构建失败。

偏好控件默认隐藏只有一个可用值的维度。需要保留时设置 `showSingle: true`。用 `presentation: "list"` 垂直排列选项，或用 `"picker"` 节省空间。若某个页面没有显示菜单，请先检查视图是否包含该页，以及当前路径是否有足够的层级。

## 组合导航和版次控件

默认 Site 主题会把命名为 `header` 和 `sidebar` 的视图分别放在页头和侧栏。只有目录、没有声明对应视图或预设时，这些区域留空。

在 `site/theme.tsx` 的主题插槽里调用 `navigationView(name, options)`，可以把命名视图放在所需位置，并用 `presentation` 选择树（`tree`）、链接（`links`）或下拉（`picker`）。`navigation.desktop` 和 `navigation.mobile` 可以分别替换桌面侧栏和手机抽屉的内容。

以下示例在页头显示栏目链接，在页头和抽屉中提供语言切换，并在正文前列出当前可用的版本。

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "header.navigation": ({ navigationView }) =>
      navigationView?.("sections", { presentation: "links", label: "Sections" }),
    "header.dimensions": ({ dimensionControls }) =>
      dimensionControls?.("header", "locale", { presentation: "picker" }),
    "navigation.drawer": ({ dimensionControls }) =>
      dimensionControls?.("drawer", "locale", { presentation: "picker" }),
    "article.before": ({ dimensionControls }) =>
      dimensionControls?.("article", "version", { presentation: "links", unavailable: "hide" }),
  },
})
```

用 `dimensionControls("header", "locale", { presentation: "picker" })` 在 `header.dimensions` 放语言下拉，或在文章插槽里放版本链接。语言切换会查找同一版本的译文。设置 `unavailable: "disable"` 可以在下拉里显示不可用的选项。需要全部版次的直达链接时，可以调用 `editionList?.()`。

在通用页面，版本选择器可以打开指定入口文档的对应版次。为 `presentation: "picker"` 添加 `entry: { document: { scope: "guide", id: "setup" }, currentLabel: "通用" }`。默认 Site 会按当前语言查找各版本的入口。在 `header.dimensions` 和 `navigation.drawer` 传入相同选项，可以在桌面和手机上提供同一组选择。

设置 `site.theme.navigationPreset: "sidebar"` 可采用目录生成的侧栏，脚手架默认使用这个预设。可选择 `"products"`，用自己声明的 `products` 视图组合产品导航。

导航配置好后，先[开发和预览站点](/zh-CN/site/development/)检查链接和搜索，再部署。
