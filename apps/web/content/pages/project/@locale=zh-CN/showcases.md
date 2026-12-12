---
route: "/showcases/"
description: "用同一个站点发布资源目录、Solid 与 React 组件示例，以及从已安装 CLI 生成的命令参考。"
---

# 构建示例项目

[示例项目](https://github.com/LioRael/docs-sdk/tree/main/examples/showcases)将三个案例构建为一个站点。在仓库根目录安装依赖并启动预览。

```sh
bun install --frozen-lockfile
bun run docs build --root examples/showcases
bun run docs preview --root examples/showcases
```

打开终端显示的预览地址。

## 同时发布资源目录和 README

打开 `/awesome/ui-sdk/`。修改 `examples/showcases/content/sources/awesome.json` 中这条记录的摘要，再次构建。页面和 `examples/showcases/dist/site/delivery/awesome/README.md` 会同步更新。示例选取了 [Awesome UI SDK](https://github.com/LioRael/awesome-ui-sdk) 的部分条目，每项都有稳定的 ID。README 直接读取[已发布的 Markdown](/zh-CN/sdk/publication/) 中的条目和分类。

## 对比不同框架下的组件

打开 `/components/bookmark/?ctx.framework=solid`，让 **Bookmark** 按钮获得焦点，按空格键，检查 `aria-pressed` 是否变为 `true`。将查询参数改为 `?ctx.framework=react` 后重复操作，再到 Code 标签页对比导入路径。页面为每个框架选择对应的[原生示例](/zh-CN/framework/components/examples/variant-playground/)。

## 查询已安装的命令

从 `/cli/check/` 打开生成的命令目录。在操作表中查找 `docs.context`，确认哪些 MCP 权限配置允许调用它。在仓库根目录运行以下命令，找到书签指南及其来源。

```sh
bun run docs context "How do I bookmark a guide?" --root examples/showcases
```

如需在不同框架中复现同一组文档编辑任务，请参阅 [Agent 基准测试](https://github.com/LioRael/docs-sdk/tree/main/scripts/competitive#compare-documentation-tasks)。
