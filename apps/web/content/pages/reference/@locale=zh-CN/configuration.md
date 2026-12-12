---
description: "在 docs.config.ts 中设置站点地址、页眉的 GitHub 仓库链接、导航和发布选项。"
---

# 项目配置

只有 `content/pages` 的项目无需配置文件即可构建。需要修改默认设置时，在项目根目录添加 `docs.config.ts`。使用 `@docs-sdk-dev/site/config` 的 `defineConfig`，编辑器就能检查配置。

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    title: "Operations handbook",
    url: "https://docs.example.org/handbook/",
    navigation: { sidebar: "section" },
  },
})
```

| 设置                   | 用途                                                                    |
| ---------------------- | ----------------------------------------------------------------------- |
| `site.title`           | 为顶栏、页面标题和 Agent 索引提供站点名。默认为「Documentation」。      |
| `site.url`             | 设置公开源站及可选的路径前缀。绝对 URL 启用站点地图和规范 URL。         |
| `site.githubUrl`       | 在默认主题顶栏添加 GitHub 仓库链接。                                    |
| `site.editUrl`         | 设置编辑链接模式，以 `{path}` 表示源文件。                              |
| `site.renderer`        | 选择 Site 渲染框架，支持 `"solid"`（默认）和 `"react"`。                |
| `site.theme`           | 设置外观、令牌、渲染器或布局。参阅[外观指南](/zh-CN/site/appearance/)。 |
| `site.navigation`      | 控制侧栏范围、标题和具名导航视图。目录排序在 `_meta.json` 中配置。      |
| `dimensions`、`scopes` | 全局或在指定作用域内声明文档版本及其来源策略。                          |
| `resourceDiscovery`    | 覆盖查找资源文件的目录和包含、排除规则，模式使用项目相对路径。          |
| `components`           | 注册提供可移植输出的具名 MDX 组件。                                     |
| `contracts`            | 设置检查的严重级别及有明确理由的例外。                                  |
| `redirects`            | 将旧路由映射到当前目标。                                                |
| `publication`          | 选择交付目标。默认构建完整网站。                                        |

把资源文件放在 `content/` 下。默认发现可识别以 `.ts`、`.mts`、`.js` 和 `.mjs` 结尾的 `.template`、`.source`、`.connection`、`.view`、`.collection`、`.component`、`.context`、`.navigation` 及 `.extension` 文件。可以将这些文件放在页面旁。用 `resourceDiscovery.roots` 选择项目内的其他目录，用 `exclude` 排除匹配的文件。使用 `docs.inputs.json` 的项目需要显式捕获标准输入外的所有自定义目录。嵌入式宿主也可以直接传资源数组。参阅[项目结构](/zh-CN/get-started/project-structure/)及[启用扩展](/zh-CN/framework/extensions/)。

从项目根目录运行 `docs validate` 编译配置、检查链接。支持的编辑器可用 `docs lsp` 获取带位置的编写诊断。字段类型及其他选项见生成的 [DocsConfig 声明](/zh-CN/reference/api/site-config/)。

在维度声明中设置 `derivation.from`，即可追踪同一文档的其他版本。参阅[多语言和多版本文档](/zh-CN/site/editions/)了解作用域、目录和文档级覆盖。

## 接入编辑器 [#connect-an-editor]

在支持语言服务器协议的编辑器里，注册项目本地的 `node_modules/.bin/docs` 命令，传入参数 `lsp --root /absolute/path/to/manual`。用 stdio 传输，将服务器接入 Markdown、MDX、JSON、TypeScript 和 TSX，并与现有语言服务器并用。

输入部分链接、MDX 组件名或 `doc()` 的字面量参数可查看可用目标。悬停在引用上可查看解析后的标识和来源。「查找引用」包括项目中支持的字面量及 Markdown 链接。保存文件会刷新项目，也会重新载入已启用扩展的贡献。

支持版本化工作区编辑的编辑器能通过与 `docs move` 和 `docs rename` 相同的语义预览，重命名支持的引用。请先保存打开的文件。移动文档会保留标识并更新受影响的链接。需要人工复核引用时，用 CLI 预览。

例如，Neovim 0.11 可以从项目目录直接启动服务器。

```lua
vim.filetype.add({ extension = { mdx = "mdx" } })
vim.lsp.config("docs_sdk", {
  cmd = { "node_modules/.bin/docs", "lsp" },
  filetypes = { "markdown", "mdx", "json", "typescript", "typescriptreact" },
  root_markers = { "docs.config.ts", "package.json" },
})
vim.lsp.enable("docs_sdk")
```

## 生成项目类型 [#generate-project-types]

使用 TypeScript 编写时，在项目根目录运行 `docs typegen --project > docs.generated.d.ts`。用仅类型导入检查字面量是否符合项目解析的 ID 和属性。

```ts
import type { DocumentId, SectionId } from "./docs.generated.js"

const document = "get-started/installation" satisfies DocumentId
const section = "body" satisfies SectionId<typeof document>
```

声明还包括模板、来源、连接、集合、视图、上下文键、维度、组件、语义实体和已启用的扩展。它们从公开的编写视图生成。增删文件、改变维度选项或更新扩展后，应重新生成。该声明文件不会加入运行时依赖。

## 捕获部署输入 [#capture-deployment-inputs]

生产端默认会发现项目输入。同仓库中的其他应用若经常导致文档快照失效，可在文档项目中添加 `docs.inputs.json`。包含导入的配置模块，以及标准 content、site 和 public 目录以外的数据。

```json
{
  "schemaVersion": 1,
  "include": ["shared/brand.ts", "specs"],
  "environment": ["DOCS_PUBLIC_ORIGIN"]
}
```

下面的配置工厂从构建捕获的输入读取公开源站。验证前在部署环境中设置它。已捕获输入变化后，需要创建新快照。

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig(({ environment }) => ({
  site: { title: "Handbook", url: environment.DOCS_PUBLIC_ORIGIN ?? undefined },
}))
```

## 项目设置 [#project-settings]

以下字段适用于源码发行版。嵌入式宿主或动态构建的项目可以用数组注册受信任资源。文件型项目在支持资源发现约定时，优先使用相应资源文件，使声明留在相关文件旁。确切类型及重载见[声明](/zh-CN/reference/api/site-config/#docsconfig)。

| 字段                    | 作用                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `access`                | 声明访问定义及策略输入。见[访问控制](/zh-CN/site/access/)。                                   |
| `assetAccess`           | 为具名资源分配独立于页面的访问策略。                                                          |
| `views`                 | 注册项目提供的文档视图或来源视图。                                                            |
| `connections`           | 向受信任来源提供具名输入连接。                                                                |
| `templates`             | 按来源和 ID 注册模板定义。                                                                    |
| `templateReplacements`  | 为指定来源和 ID 替换模板。                                                                    |
| `collections`           | 注册页面集合，或从捕获输入和语义实体构建集合。                                                |
| `sources`               | 添加来源实例和支持的提供方对象。                                                              |
| `resourceDiscovery`     | 设置资源根目录及包含、排除选择器。                                                            |
| `metadata`              | 注册发布物的元数据贡献。                                                                      |
| `ogTemplates`           | 注册社交预览卡片布局。                                                                        |
| `ogRenderers`           | 注册自定义社交预览图渲染实现。                                                                |
| `context`               | 定义可用上下文键、默认值及绑定策略。                                                          |
| `values`                | 向静态投影提供值及受信任的计算。                                                              |
| `publication`           | 配置交付目标和输出。                                                                          |
| `extensions`            | 启用可复用的能力组合。使用 `{ extension, mode: "defaults" }` 提供可被显式资源覆盖的默认贡献。 |
| `outlines`              | 注册具名语义目录定义。                                                                        |
| `examples`              | 注册经验证、有投影或可交互的示例。                                                            |
| `packageIncludes`       | 固定项目可包含的已安装包文档。                                                                |
| `modules`               | 将工作区文档或已安装文档挂入当前项目。                                                        |
| `module`                | 定义项目模块的导入和导出。                                                                    |
| `entities`              | 向语义索引贡献独立事实。                                                                      |
| `relations`             | 贡献语义实体之间的带类型关联。                                                                |
| `pages`                 | 添加显式提供的页面输入。                                                                      |
| `pageDiscovery`         | 定制哪些文件系统输入转换为逻辑页面。                                                          |
| `pageDiscovery.include` | 选择纳入发现的项目相对文件。                                                                  |
| `pageDiscovery.exclude` | 排除原本符合发现条件的文件。                                                                  |
| `pageDiscovery.map`     | 将输入文件映射到逻辑路径，返回 `undefined` 则跳过。                                           |
| `components`            | 添加具有公开属性和可移植投影的具名组件。                                                      |
| `frontmatter`           | 用同一 schema 验证元数据，或为当前文档选择 schema。                                           |
| `metadataSchemas`       | 注册目录或页面可选择的具名元数据 schema。                                                     |
| `contracts`             | 设置内置和项目规则的严重级别及例外。                                                          |
| `contractRules`         | 添加对已编译文档执行的确定性规则。                                                            |
| `scopes`                | 将维度声明应用到确切的逻辑文档作用域。                                                        |
| `dimensions`            | 声明共享维度策略，或决定版本 URL 中维度值的顺序。                                             |
| `editions`              | 设置默认版本、可用语言、回退和版本入口页。                                                    |
| `urls`                  | 决定版本路由的形成方式和发布哪些兼容路由。                                                    |
| `redirects`             | 将迁移后的具体旧 URL 映射到规范目标。                                                         |

### 核对默认值 [#defaults-worth-checking]

- 未配置 `publication` 时，发布器输出网页、Markdown、语义和搜索目标。显式列出目标时仍保留 Markdown 和语义输出，加入 `web` 也会加入搜索。查看发布物的投影目录，确认可移植构建实际包含哪些目标。
- 默认站点名称为 `Documentation`。显式名称必须含有非空白字符，首尾空白会被去除。未设置 `site.url` 时，路由相对于发布物解析，站点地图等需要部署绝对地址的数据不会生成。
- 搜索投影默认排除围栏中的代码。读者需要搜索完整命令或代码标识符时，将 `site.searchCode` 设为 `"include"`。Markdown 和 HTML 仍保留代码。
- 只有 `site.migrateLegacyContext: true` 才会读取旧版按源存储的 Context 键。请在专用源上使用。站点在不同路径前缀之间迁移时，可设置稳定的 `site.persistenceId`。
- 版本 URL 默认同时包含维度名称和值，例如 `/guide/version/v2/install/`。`urls.omitDefaults` 和 `urls.redirectPairs` 都需要显式启用。前者需要默认语言或版本，后者需要 `urls.editions: "values"`。
- 未设置 `site.navigation.sidebar` 时，默认 Site 组件会在适用时把侧栏范围限定到当前章节。如果需要一并展示所有章节，显式设置 `"all"`。使用 `"auto"` 可让较大的导航树启用窗口化策略。

### 呈现与交付 [#presentation-and-delivery]

| 字段                      | 作用                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `site`                    | 集中管理 Web 宿主的发布设置。                                                               |
| `site.title`              | 提供站点标题，默认为 `Documentation`。                                                      |
| `site.url`                | 设置绝对公开 URL 和可选的挂载前缀。                                                         |
| `site.agent`              | 设为 `true` 时发布[面向 Agent 的公开接口](/zh-CN/site/deploy/#publish-an-agent-interface)。 |
| `site.githubUrl`          | 为默认主题顶栏设置 HTTPS GitHub 仓库链接，与页面编辑链接分别配置。                          |
| `site.editUrl`            | 替换项目相对的 `{path}` 以生成编辑链接。                                                    |
| `site.image`              | 提供旧式全站社交分享图。新项目可声明元数据或使用 `content/og.png`。                         |
| `site.context`            | 为浏览器读者发布上下文策略。                                                                |
| `site.vite`               | 通过 [Vite 集成](/zh-CN/framework/vite/) 配置 Site 插件、开发代理和按阶段生效的选项。       |
| `site.persistenceId`      | 设置偏好使用的稳定项目标识，默认回退到项目包名。                                            |
| `site.theme`              | 选择主题及呈现设置。                                                                        |
| `site.motion`             | 设置站点默认的[文档动效策略](/zh-CN/site/appearance/#configure-document-motion)。           |
| `site.labels`             | 程序化覆盖内置或自动发现的界面文案。                                                        |
| `site.searchCode`         | 将代码纳入或排除出搜索投影。                                                                |
| `site.outline`            | 设置发布物的默认目录视图。                                                                  |
| `site.navigation`         | 设置已发布站点的导航呈现。                                                                  |
| `site.navigation.views`   | 显式注册具名视图。优先通过 `*.navigation.ts` 自动发现。                                     |
| `site.navigation.sidebar` | 选择 `all`、`section`、`window` 或 `auto` 侧栏行为。                                        |
| `site.navigation.titles`  | 为导航作用域指定显示标题。                                                                  |
| `site.access`             | 设置站点访问规则。页面和资源也可以配置规则。                                                |
| `site.auth`               | 为宿主管理的访问流程提供认证路由。                                                          |
| `site.auth.login`         | 将访客链接或重定向到登录路由。                                                              |
| `site.auth.denied`        | 指定访问被拒绝时的目标。                                                                    |
| `site.auth.upgrade`       | 指定申请额外权限的目标。                                                                    |
| `site.auth.logout`        | 提供宿主的登出链接。                                                                        |
| `site.auth.routes`        | 标记由宿主管理的认证路由，供文档服务器识别。                                                |
