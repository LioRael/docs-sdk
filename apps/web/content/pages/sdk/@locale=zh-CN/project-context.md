---
dimensions: { locale: zh-CN }
description: "在本地根据项目选择阅读偏好，并在分享前检查链接。"
---

# 根据项目选择文档

在使用依赖的项目中运行已安装的 CLI。在工作区根目录下，可以用 `--from` 选择应用。

```sh
docs connect --from apps/store --json
docs connect https://docs-sdk.dev/framework/hosts/ --from apps/store --guide local-setup
```

第一条命令读取本地清单，检查可识别的依赖、锁文件、TypeScript 配置和 Next.js 路由目录。对比 `dependencies` 中声明的版本范围与 `installed` 中实际解析的版本。含 Next.js 和 React 的应用会选中 `framework=react` 和 `integration=next`。同时使用多个框架时，可能需要手动指定。

第二条命令输出链接和新增 Markdown 文件的差异。先检查路径和命令，再在编辑器中应用。如果目标文件已存在，预览会停止。两条命令都不会上传文件、启动服务器或写入指南。

## 为已有应用匹配指南 [#adaptive]

在[匹配你的项目](/zh-CN/framework/hosts/#match-project)中选择 `package.json`。浏览器在本地读取文件。使用 Next.js 时，请再选择路由。点击“应用到本页示例”后，页面会更新它支持的框架、集成方式和包管理器。“清除”会移除本次选择。要更改已保存的阅读偏好，请使用站点的选择器。

用 `docs connect --help` 确认当前 CLI 支持 `--adapt`，再核对本地安装的版本。

```sh
docs connect --adapt --from apps/store --json
docs connect --adapt --from apps/store --context '{"router":"app","locale":"zh-CN"}' --guide local-setup
```

查看 `reading.guide` 和 `reading.checks`。安装版本优先于声明范围。项目符合要求且已确定包管理器时，结果会为缺少的包提供安装命令。要求来自构建 CLI 时的清单，请先核对所用仓库里可用的版本。

- `review` 表示缺少必要依赖、版本声明无法直接判断，或仅部分版本符合要求。安装项目依赖后再检查。
- `conflict` 会标明包名和所需范围。修改应用前先[检查升级影响](/zh-CN/sdk/upgrade-guide/)。
- `unmatched` 表示没有指南符合当前 Context，请手动指定宿主。

本地 Agent 可在只读模式下向 `docs.connect` 传入 `{"from":"apps/store","adapt":true}`。返回值含可识别的版本声明和本地安装版本。分享时只发送链接，即可只传递公开偏好。

## 覆盖选项

```sh
docs connect --from apps/store --context '{"framework":"solid","packageManager":"bun"}'
docs context "render a guide" '{"framework":"react"}' --project apps/store
```

第二条命令需要在 CLI 根目录下已有构建完成的发布物。显式选项优先。链接包含 `pm` 和 `ctx.framework` 等公开偏好，站点采用自己声明的选项。分享自定义网址前，请检查原有的查询参数和片段。依赖名称、版本和文件路径留在本地。

在[演练场](/zh-CN/playground/)选择本地清单，无需运行 CLI 即可切换示例。应用可从 `@docs-sdk-dev/core/project-context` 导入 `inferProjectContext` 并传入解析后的 JSON。浏览器函数仅读取该对象。要查看对应版本的指南，请[解析已安装模块](/zh-CN/sdk/linker/)。

## 匹配自己的发行版本 [#your-releases]

列出站点可用的指南。用 `when` 指定 [Context 条件](/zh-CN/sdk/context/)，用 `requires` 声明版本范围。符合要求的指南按声明顺序选择。

```ts
import { adaptProject, guidePackages, projectGuideURL } from "@docs-sdk-dev/core/adaptive"
import { inferProjectContext } from "@docs-sdk-dev/core/project-context"

const guides = [
  { id: "v2", title: "Start with v2", href: "/v2/", requires: { orchard: "^2" } },
  { id: "v1", title: "Start with v1", href: "/v1/", requires: { orchard: "^1" } },
]
const manifest = { packageManager: "pnpm@10", dependencies: { orchard: "^1.4.0" } }
const profile = inferProjectContext(manifest, guidePackages(guides))
const reading = adaptProject(profile, guides)
if (reading.guide) console.log(projectGuideURL(reading.guide.href, reading.context))
```

输出为 `/v1/?pm=pnpm`。传入 `{ ...profile, installed: { orchard: "2.1.0" } }` 后，会根据已解析的版本选中 v2。用 `compatible` 核对项目中已有的可选包，用 `install` 指定缺失依赖的确切安装版本。应用自行决定何时展示建议的命令。

在 Solid 岛屿中从 `@docs-sdk-dev/solid/project-guide` 导入 `ProjectGuidePicker`，传入同一组 `guides`，并引入 `@docs-sdk-dev/web/project-guide.css`。官网选择器从 `@docs-sdk-dev/cli/project-guide` 调用 `docsSdkGuides("zh-CN")`。保留带链接的文字说明，方便没有启用 JavaScript 的读者。
