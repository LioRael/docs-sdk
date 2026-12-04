---
translatedFrom: "a784d6087dbbcac054bba7ecdd7a9b57e432f11a27def793ee326da0fabeef89"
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

## 移动已发布的页面 [#move-a-published-page]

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
  nav.group("Acme Cloud", [
    nav.directory("cloud/guides", { role: "section" }),
  ], { id: "cloud", role: "product" }),
  nav.group("Acme SDK", [
    nav.directory("sdk/clients", { role: "section" }),
  ], { id: "sdk", role: "product" }),
])
```

Docs SDK 自动发现这个文件，并从文件名推导视图 ID `products`。目录节点使用 `_meta` 中的标题和顺序，支持本地化标题和子目录，并纳入当前版本已发布的对应文档。新增页面只需添加文件。

用 `children` 将显式编排与目录自动发现组合，在其余页面和子目录应出现的位置添加 `nav.auto()`。也可以通过 `site.navigation.views` 或安装的 Extension 提供具名视图。目录路径相对于页面根目录，省略 `@locale=zh-CN` 之类的版本目录。

页面第一次出现的位置决定直接访问时显示的产品和栏目。给分组使用不同的 ID，并确保各产品和栏目的第一条路由适合作为入口。视图之外的页面会使用第一个可见产品及其第一个栏目。没有可访问文档链接的分组不会出现在产品和栏目选择器中。侧栏和上一篇、下一篇链接以当前选中的栏目为范围。

默认主题会从视图生成产品切换器和栏目栏。窄屏下，两者都在导航抽屉中。若可见产品名称都以同一单词开头，该单词会成为品牌区域中独立的首页链接。产品切换器可显示本地化的 `description`。产品和栏目链接在静态 HTML 中即可使用。启用 JavaScript 后，品牌菜单支持方向键和键入匹配。搜索默认限定在当前产品内，关闭筛选后可搜索所有有权访问的文档。要跨访问保存读者主动选择的产品，可用 `fromNavigation("products", { role: "product" })` 声明 `product` 阅读偏好，并启用本地持久化。自定义主题和其他宿主可以通过 `reader.navigation(identity, "products")` 使用同一份导航编排。

通过导航编排，可以把一篇文档与其他作用域中的页面归到一起。文档仍保有自己的标识、URL、版本策略和访问规则。需要把生成页面编入同一组时，在分组中使用 `nav.collection("release-notes")`。

导航配置好后，先[开发和预览站点](/zh-CN/site/development/)检查链接和搜索，再部署。
