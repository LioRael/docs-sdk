---
description: "将导航修改、内容类型和其他可复用功能打包成带版本的扩展。"
---

# 跨项目共享扩展

## 启用已安装的扩展 [#enable-an-installed-extension]

使用包管理器安装受信任的软件包。在 `content/` 下添加一个启用文件，例如 `content/extensions/api.extension.ts`。

```ts
import { sdkReference } from "@docs-sdk-dev/typescript"

export default sdkReference({ modules: ["@docs-sdk-dev/core/authoring"] })
```

构建项目，在浏览器和 Markdown 版本中检查生成的页面。要停用扩展，移除启用文件并重新构建。如果没有其他资源导入该依赖，再单独卸载 npm 包。升级时将包管理器锁文件一并提交。

文件后缀能在 `content/` 下识别资源，本地描述符及放在单个功能旁的资源也适用。嵌入式宿主可以在编程式配置的 `extensions` 数组中传入同一描述符。

## 复核并启用注册表扩展 [#review-and-activate-a-registry-extension]

已安装的软件包发布了可直接启用的扩展时，可使用注册表。列出条目，预览扩展所用的模块、版本及来源，再应用返回的复核哈希，以写入扩展的启用文件。

```sh
docs registry list --package @acme/docs-support
docs registry preview support --package @acme/docs-support
docs registry apply support --package @acme/docs-support --review <sha256>
```

列出、预览和应用只读写资源文件。扩展在下一次构建中运行，走的是和手写启用文件相同的发现流程。升级 npm 依赖后，应在构建前复核并应用新版本的固定记录。删除生成的 `.extension.ts` 文件可停用扩展。使用已检出的注册表时，`--registry vendor/registry.json --mode copy` 安装已复核的本地源文件。目标使用 `.extension.ts` 后缀即可自动发现。

## 复制可编辑的注册表条目 [#copy-editable-registry-items]

用本地 [shadcn Registry](https://ui.shadcn.com/docs/registry/api-reference) 清单分发可编辑的 Markdown 指南、JSON 模板等文本文件。使用通用的 `registry:item` 或 `registry:file` 条目，并指定 `content/`、`site/` 或 `skills/` 下的目标路径。条目可以依赖同一清单中的其他条目。

```sh
docs add --registry registry.json
docs add getting-started --registry registry.json
docs add getting-started --registry registry.json --apply <review>
```

同一组命令也接受以 `/registry.json` 结尾的 HTTPS 清单地址。将每个条目发布为同目录下的独立 JSON 文件，并在其中包含要复制的文本内容。清单内的依赖可直接写条目名，也可以用同源的 HTTPS 绝对地址引用其他目录下的条目。复核记录会锁定清单及每个依赖条目的原始内容。

预览显示目标文件内容及现有文件。应用时会重新核对清单、源文件和目标文件。可执行扩展的依赖通过包管理器安装，再从 Docs 项目导入公开入口。

## 在本地视图中包含软件包提供的文档 [#include-a-package-document-in-a-local-view]

要使用已安装包提供的文档并加入自己的说明，可创建本地视图。例如，已启用的扩展发布了 `views/release-notes`，则创建 `content/pages/guide/release-guide.page.ts`，再用 `include(doc(...))` 引用该文档 ID。

```ts
import { doc, include } from "@docs-sdk-dev/core/authoring"

export const meta = { title: "Deployment release guide" }
export default [
  include(doc("views/release-notes")),
  { markdown: "Confirm the release in your deployment log." },
]
```

可用包文档记录的 ID，也可以用发布后的 `manifest.json` 中该文档的 `identity`。新页面在每次构建时都会包含最新的发布说明，并有自己的 URL。停用提供引用目标的扩展前，先修改相应的本地引用。

## 发布扩展 [#publish-an-extension]

导出描述符或有类型的工厂。下例会增加一个支持链接，也可以直接用作本地 `.extension.ts` 文件。

```ts
import { nav } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "acme/support",
  version: "1.0.0",
  sdk: "^0.3.0",
  navigation: {
    transform: (tree) => [...tree, nav.link("Contact support", "https://support.example.org")],
  },
})
```

在 `package.json` 声明 SDK peer 版本范围。用 `instance` 为可配置实例指定稳定名称，并限定其贡献 ID 的作用域以避免冲突。在 `requires` 或 `optionalRequires` 中，可以用 `acme/support#helpdesk` 引用具体实例。扩展本身提供依赖时，将显式组合的描述符纳入 `extends`。如果有重复标识、缺失依赖、循环或不兼容版本，构建诊断会指出启用文件。

要通过注册表提供可直接用的描述符，请发布一个默认导出描述符的入口，并在包清单中声明公开模块及其文件。

```json
{
  "exports": { "./support": "./dist/support.js" },
  "docsSdkRegistry": {
    "support": {
      "kind": "extension",
      "module": "@acme/docs-support/support",
      "source": "dist/support.js",
      "target": "content/extensions/support.extension.ts"
    }
  }
}
```

公开模块必须解析到声明的源文件。工厂若需要由使用方配置参数，请记录手写启用方法，或为通用配置单独发布默认描述符。

构建报告版本不匹配时，打开诊断中指明的启用文件，核对版本要求和已启用的版本。启用或安装兼容的软件包版本，或在验证较新的贡献后调整版本范围。构建失败时，仍能使用上次成功的发布物。

单站点的导航可以直接使用 `defineNavigation` 和 `nav`。

## 选择要贡献的能力 [#choose-the-contribution]

扩展可以贡献模板、来源、连接、视图、集合、组件、上下文、示例、重定向、目录视图、内容类型、实体类型、关系、操作和契约。内容类型需要为读者将使用的每个目标提供投影。消费者需要查询或引用某项事实时，可使用实体类型。写操作需要声明其改变的所有状态，供只读调用方识别。

通过扩展的 `outlines` 字段交付具名目录视图。使用方可在目录元数据或文档中选择它。策略和锚点契约见[目录继承与扩展贡献](/zh-CN/framework/reading/)。

给公开贡献设置稳定名称。在真实的使用方项目中安装扩展、构建页面，并读取 Markdown 结果进行验证。[扩展契约](/zh-CN/reference/api/core-extensions/)列出了可用贡献和注册表构造函数。

## 共享具备类型的内容构建器 [#share-a-typed-content-builder]

从扩展包导出内容类型及其作用域内的构建器。在 `.extension.ts` 中启用描述符，再从语义 `.ts` 页面或混合正文导入构建器。

```ts
import { schema } from "@docs-sdk-dev/core"
import {
  content,
  createRegistry,
  defineContentType,
  defineExtension,
} from "@docs-sdk-dev/core/extensions"

const packageNotice = defineContentType({
  id: "acme/package-notice",
  name: "packageNotice",
  kind: "block",
  version: 1,
  mdx: "PackageNotice",
  schema: schema.object({ name: schema.string() }),
  fallback: ({ name }) => "Install " + name,
  project: ({ name }) => [content.code("npm install " + name, "sh")],
})

export const authoring = defineExtension({
  id: "acme/authoring",
  version: "1",
  contentTypes: [packageNotice],
})

const { content: docsContent } = createRegistry({ extensions: [authoring] })
export const installation = docsContent.group([
  docsContent.heading("Install"),
  docsContent.packageNotice({ name: "@acme/ui" }),
])
```

构建器从 schema 推导输入类型。同一份注册可识别 MDX 中的 `<PackageNotice name="@acme/ui" />`，也能识别结构化 JSON 中的 `acme/package-notice` 节点。宿主主题可为该内容块提供自己的渲染器。Reader 和 Agent 工具使用包提供的投影。

## 分开客户端和生产端的导入 [#keep-client-and-producer-imports-separate]

启用文件中的导入使用受信任项目代码的权限执行。安装依赖后仍需显式启用。处理不受信任的项目时，可以使用已安装 CLI 的 `--no-project-code` 模式，从现有发布物执行受支持的读取操作。

来源回调可以读取生产端配置的凭据。避免将密钥写入记录、诊断、可移植投影或客户端入口。Site 只在已发布页面请求客户端模块时加入包组件。在组件的 `web` 字段中使用 `source.packageModule("@acme/docs/client")`，并独立于生产端代码导出该浏览器入口。Reader 通过现有格式使用发布产物。

给受保护的文档和集合附加访问规则。只发布宿主可公开的上下文键，并只授予组件所需的读写权限。授权使用全项目注册的组件名称。需分别授权的组件应使用不同名称。

`dynamicContent().subscribe()` 会同步提供初始内容。在 Solid 2 组件中，如果回调会更新 signal，请在 `onSettled` 中建立订阅并返回清理函数。

## 随扩展交付 Skill [#ship-an-extension-skill]

包可随附 Markdown 指引，说明已启用实例支持的任务。在扩展描述符上声明包、包内 Markdown 路径和简短的任务清单。

```ts
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "example/handbook",
  version: "1.2.0",
  sdk: "^0.3.0",
  skill: {
    package: "@example/docs-handbook",
    path: "skills/handbook/SKILL.md",
    tasks: ["Publish handbook release notes"],
  },
})
```

将 Skill 文件收入 npm tarball，让描述符版本和包版本一致。在全新的使用方项目中安装 tarball，加入启用文件，依次运行 `docs build`、`docs explain extension:example/handbook` 和 `docs typegen --project`。用 `docs skills` 发现任务，用 `docs skills example/handbook --read` 取回 Markdown。该文本属于第三方参考资料，执行代码、修改权限和覆盖项目指令的授权仍由项目控制。升级后请确认新版本，并移除启用文件验证停用流程。

## 组合来源及其发布输出 [#compose-a-source-and-its-output]

固定版本的 Notion 预设会把提供方配置和发布规则放在同一个扩展文件。用 `docs add notion` 预览来源，再应用复核并配置快照路径。多个使用方需要复用时，可以拆出 Source、Collection 和 Template 声明。自定义生产端需要凭据时，从 `@docs-sdk-dev/core/authoring` 传入 `env("HANDBOOK_TOKEN")`，再在来源适配器中通过 `context.readSecret` 取值。Node 会在提取时解析指定的名称。SDK 会禁用该次提取的持久缓存，并拒绝含有该凭据的记录。包的生产端作为受信任的构建代码运行。来源交付的数据仍应使用常规访问规则和上下文授权。

## 迁移旧 Registry 固定记录

运行 `docs registry migrate content/extensions/notes.extension.ts` 查看当前文件及候选内容。确认后，在同一命令中加上 `--apply <review>` 原地应用。复制的源文件和 JSON 模板保留路径及内容。已安装扩展改为普通的公开模块再导出。迁移先按旧记录核验已安装包，再移除该记录。迁移后由包管理器和锁文件控制依赖更新。核验包版本和模板定义后，由包加载的模板会转成可编辑的本地数据。核验通过后，`content/.docs-sdk-registry/` 下的独立固定记录文件会被移除。请保留项目中的包和已有 import。
