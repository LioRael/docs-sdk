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

## 覆盖选项

```sh
docs connect --from apps/store --context '{"framework":"solid","packageManager":"bun"}'
docs context "render a guide" '{"framework":"react"}' --project apps/store
```

第二条命令需要在 CLI 根目录下已有构建完成的发布物。显式选项优先。链接包含 `pm` 和 `ctx.framework` 等公开偏好，站点采用自己声明的选项。分享自定义网址前，请检查原有的查询参数和片段。依赖名称、版本和文件路径留在本地。

在[演练场](/zh-CN/playground/)选择本地清单，无需运行 CLI 即可切换示例。应用可从 `@docs-sdk-dev/core/project-context` 导入 `inferProjectContext` 并传入解析后的 JSON。浏览器函数仅读取该对象。要查看对应版本的指南，请[解析已安装模块](/zh-CN/sdk/linker/)。
